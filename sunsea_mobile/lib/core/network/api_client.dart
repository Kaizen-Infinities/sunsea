import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import '../constants/api_constants.dart';

/// Custom exception for API errors.
class ApiException implements Exception {
  final String message;
  final int? statusCode;

  ApiException(this.message, [this.statusCode]);

  @override
  String toString() => message;
}


/// Global HttpOverrides pinning ONLY the temporary office server's self-signed X.509 cert
/// so Image.network / NetworkImage loads `/uploads/cheques/...` securely without disabling TLS.
class PinnedOfficeHttpOverrides extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) {
    return super.createHttpClient(context)
      ..badCertificateCallback = ApiClient.verifyPinnedOfficeCert;
  }
}

/// Core API Client handling HTTP requests, Bearer auth headers, serialization,
/// and automatic smart failover between USB ADB reverse and Wi-Fi IP.
class ApiClient {
  final String? _customBaseUrl;
  final Duration timeout;
  final Map<String, String> defaultHeaders;
  String? _authToken;
  static String? _globalAuthToken;

  static String? _cachedWorkingBaseUrl;
  static GlobalKey<NavigatorState>? navigatorKey;
  static bool _isRedirectingToLogin = false;

  // Temporary office server (106.51.102.83) uses a self-signed certificate.
  // Pin its exact X.509 DER bytes so only this server cert is accepted;
  // all other hosts (including future production domains) use strict CA checks.
  static const String _pinnedOfficeHost = '106.51.102.83';
  static final List<int> _pinnedOfficeCertDer = base64Decode(
    'MIIDIDCCAgigAwIBAgIURQ7cC8JZrVq26Z5Zld7xvPJBP78wDQYJKoZIhvcNAQEL'
    'BQAwFzEVMBMGA1UEAwwMMTkyLjE2OC4xLjY5MB4XDTI2MTEzMDA1NTM1NloXDTI5'
    'MDMwNDA1NTM1NlowFzEVMBMGA1UEAwwMMTkyLjE2OC4xLjY5MIIBIjANBgkqhkiG'
    '9w0BAQEFAAOCAQ8AMIIBCgKCAQEAq1zlREiPtkLWVsqP1KON5F88zWSImvT+yANC'
    'x31w2CpsjSYc8OuPhVqLwPmN0+7Xx3h4WBwVivo5xYZeE4gEzNavGz3VuMiTxFxb'
    'VjNwpui1IU5PfIIsaHroLxTgS/kN3nbtlr+/QyUEA6y3VTF+m7uAjIlKLqt/35o8'
    'pfMyOiIDwnJW1FIxCGeWtyRi1icfajot5V2Npc2JjH60nSIHYVt2QpoCEivo1wVw'
    '5QW2U6VauqYfHhuCMWnCPwo+iSWBjL1ZwMZkmtLWgXbTNiLHoFw8Ds0crNrDV7Qh'
    '8I9Xi8aGjN1/wgWadegu0TfUp5vzhjADFCQEufcz9c1OMV19ZQIDAQABo2QwYjAd'
    'BgNVHQ4EFgQUhCEusMvawhCrE3/FwTpHPeKYy5cwHwYDVR0jBBgwFoAUhCEusMva'
    'whCrE3/FwTpHPeKYy5cwDwYDVR0TAQH/BAUwAwEB/zAPBgNVHREECDAGhwTAqAFF'
    'MA0GCSqGSIb3DQEBCwUAA4IBAQBnvtctgd7RA6V6aq5eu+OSsfitaMrKHj5za2vf'
    'EVlDXRFkTtNjos0bVKPtESZZWkfnwzRdMNEUzbxKgQLZxox54jKbegDBDUEsOEzq'
    'aa9pEs6EyiiEHhq5/DaDC4vJQHZgiQZvjf1yilBJAdeGfHLoAjS54s2cK/nab6hQ'
    'MiCK6SAOL9e/AsPn78BrECZ6to+HYfQcoPtBJmh2dVt2lAW/AVQ7j+amj9MiTbrZ'
    'qM817fKhJlk+lywqT+2VHAfBaWpXs/2QuPxhTI4nrPQ6fmbB303BQh9HIZOK257U'
    'ipUAyr8/lMOYzLubfzstsCky36CA5xcGkA9pv4OjFg4UICe+',
  );

  static bool verifyPinnedOfficeCert(
    X509Certificate cert,
    String host,
    int port,
  ) {
    if (host != _pinnedOfficeHost) return false;
    final der = cert.der;
    if (der.length != _pinnedOfficeCertDer.length) return false;
    for (var i = 0; i < der.length; i++) {
      if (der[i] != _pinnedOfficeCertDer[i]) return false;
    }
    return true;
  }

  ApiClient({
    String? baseUrl,
    this.timeout = const Duration(seconds: 25),
    Map<String, String>? defaultHeaders,
  })  : _customBaseUrl = baseUrl,
        defaultHeaders = defaultHeaders ??
            {
              HttpHeaders.contentTypeHeader: 'application/json',
              HttpHeaders.acceptHeader: 'application/json',
            };

  String get baseUrl => _cachedWorkingBaseUrl ?? _customBaseUrl ?? ApiConstants.baseUrl;

  /// Sets the JWT Bearer token for authenticated requests
  void setAuthToken(String? token) {
    _authToken = token;
    _globalAuthToken = token;
  }

  static void setGlobalAuthToken(String? token) {
    _globalAuthToken = token;
  }

  static String? get globalAuthToken => _globalAuthToken;

  String? get authToken => _authToken ?? _globalAuthToken;

  static void resetWorkingBaseUrl() {
    _cachedWorkingBaseUrl = null;
  }

  /// Candidate URLs in priority order.
  List<String> get _candidateUrls {
    if (_customBaseUrl != null) {
      return [_customBaseUrl];
    }
    final list = <String>[];
    if (_cachedWorkingBaseUrl != null) {
      list.add(_cachedWorkingBaseUrl!);
    }

    final primary = ApiConstants.baseUrl;
    if (!list.contains(primary)) {
      list.add(primary);
    }

    return list;
  }

  Future<dynamic> get(String endpoint, {Map<String, String>? headers}) async {
    return _sendWithFallback('GET', endpoint, headers: headers);
  }

  Future<dynamic> post(
    String endpoint, {
    Map<String, String>? headers,
    Map<String, dynamic>? body,
  }) async {
    return _sendWithFallback('POST', endpoint, headers: headers, body: body);
  }

  Future<dynamic> put(
    String endpoint, {
    Map<String, String>? headers,
    Map<String, dynamic>? body,
  }) async {
    return _sendWithFallback('PUT', endpoint, headers: headers, body: body);
  }

  Future<dynamic> patch(
    String endpoint, {
    Map<String, String>? headers,
    Map<String, dynamic>? body,
  }) async {
    return _sendWithFallback('PATCH', endpoint, headers: headers, body: body);
  }

  Future<dynamic> delete(String endpoint, {Map<String, String>? headers}) async {
    return _sendWithFallback('DELETE', endpoint, headers: headers);
  }

  Future<dynamic> postMultipart(
    String endpoint, {
    required String fieldName,
    required File file,
    String? contentType,
    Duration? requestTimeout,
  }) async {
    return _runWithFallback(
      endpoint,
      (candidate) => _executeMultipartRequest(
        candidate,
        endpoint,
        fieldName: fieldName,
        file: file,
        contentType: contentType,
        requestTimeout: requestTimeout ?? const Duration(seconds: 90),
      ),
    );
  }

  /// Sends request with automatic smart failover
  Future<dynamic> _sendWithFallback(
    String method,
    String endpoint, {
    Map<String, String>? headers,
    Map<String, dynamic>? body,
  }) async {
    return _runWithFallback(
      endpoint,
      (candidate) => _executeRequest(
        candidate,
        method,
        endpoint,
        headers: headers,
        body: body,
        requestTimeout: timeout,
      ),
    );
  }

  Future<dynamic> _runWithFallback(
    String endpoint,
    Future<dynamic> Function(String candidate) execute,
  ) async {
    final candidates = _candidateUrls;
    ApiException? lastError;

    for (final candidate in candidates) {
      try {
        debugPrint('🔄 [API] Trying backend URL: $candidate$endpoint');
        final result = await execute(candidate);
        _cachedWorkingBaseUrl = candidate;
        debugPrint('✅ [API] Connected to backend successfully via $candidate');
        return result;
      } on ApiException catch (e) {
        if (candidate == _cachedWorkingBaseUrl) {
          _cachedWorkingBaseUrl = null;
        }
        // If server responded with an HTTP status code (e.g. 400 Bad Request, 401 Unauthorized),
        // the backend IS connected and working! Throw immediately so the user sees the real message.
        // For 404: only skip and try the next candidate if it looks like a raw "route not found"
        // (message starts with "HTTP 404" meaning no JSON body was parsed).
        // A 404 with a real JSON message (e.g. "No registered account found...") is a semantic
        // business error and must be rethrown immediately, not retried on other base URLs.
        final isRawRouteNotFound = e.statusCode == 404 &&
            (e.message.startsWith('HTTP 404') || e.message.toLowerCase() == 'not found');
        if (e.statusCode != null &&
            e.statusCode! >= 400 &&
            e.statusCode! < 500 &&
            !isRawRouteNotFound) {
          _cachedWorkingBaseUrl = candidate;
          if (e.statusCode == 401) {
            // Only auto-redirect to login if there was an active authenticated session.
            // During the login request itself there is no token, so we must NOT redirect —
            // that would destroy the login page before the error message is shown.
            final hadToken = (_authToken != null && _authToken!.isNotEmpty) ||
                (_globalAuthToken != null && _globalAuthToken!.isNotEmpty);
            _authToken = null;
            _globalAuthToken = null;
            if (hadToken && !_isRedirectingToLogin) {
              _isRedirectingToLogin = true;
              Future.microtask(() {
                navigatorKey?.currentState?.pushNamedAndRemoveUntil(
                  '/login',
                  (route) => false,
                );
                _isRedirectingToLogin = false;
              });
            }
          }
          rethrow;
        }
        lastError = e;
        debugPrint('⚠️ [API] Connection attempt failed on $candidate: ${e.message}');
      } catch (e) {
        if (candidate == _cachedWorkingBaseUrl) {
          _cachedWorkingBaseUrl = null;
        }
        debugPrint('⚠️ [API] Error on $candidate: $e');
        lastError = ApiException(e.toString());
      }
    }

    throw lastError ??
        ApiException(
          'Unable to reach backend at ${ApiConstants.baseUrl}.',
        );
  }

  Future<dynamic> _executeRequest(
    String targetBaseUrl,
    String method,
    String endpoint, {
    Map<String, String>? headers,
    Map<String, dynamic>? body,
    Duration? requestTimeout,
  }) async {
    final effectiveTimeout = requestTimeout ?? timeout;
    final client = HttpClient()
      ..connectionTimeout = const Duration(seconds: 6)
      ..badCertificateCallback = verifyPinnedOfficeCert;

    try {
      final uri = Uri.parse(
        endpoint.startsWith('http') ? endpoint : '$targetBaseUrl$endpoint',
      );
      final request = await client.openUrl(method, uri).timeout(effectiveTimeout);

      defaultHeaders.forEach((k, v) => request.headers.set(k, v));
      final activeToken = _authToken ?? _globalAuthToken;
      if (activeToken != null && activeToken.isNotEmpty) {
        request.headers.set(HttpHeaders.authorizationHeader, 'Bearer $activeToken');
      }
      headers?.forEach((k, v) => request.headers.set(k, v));

      if (body != null) {
        final bodyBytes = utf8.encode(jsonEncode(body));
        request.contentLength = bodyBytes.length;
        request.add(bodyBytes);
      }

      debugPrint('🚀 [API Request] $method $uri');

      final response = await request.close().timeout(effectiveTimeout);
      final responseBody = await response.transform(utf8.decoder).join();
      return _parseHttpResponse(response, responseBody);
    } on SocketException catch (e) {
      throw ApiException('Network unreachable (${e.message})');
    } on TimeoutException {
      throw ApiException('Connection timed out to $targetBaseUrl');
    } on FormatException {
      throw ApiException('Invalid response format from server');
    } finally {
      client.close();
    }
  }

  Future<dynamic> _executeMultipartRequest(
    String targetBaseUrl,
    String endpoint, {
    required String fieldName,
    required File file,
    String? contentType,
    required Duration requestTimeout,
  }) async {
    final client = HttpClient()
      ..connectionTimeout = const Duration(seconds: 15)
      ..badCertificateCallback = verifyPinnedOfficeCert;

    try {
      final uri = Uri.parse(
        endpoint.startsWith('http') ? endpoint : '$targetBaseUrl$endpoint',
      );
      final request = await client.postUrl(uri).timeout(requestTimeout);
      request.bufferOutput = false;
      request.headers.set(HttpHeaders.acceptHeader, 'application/json');

      final activeToken = _authToken ?? _globalAuthToken;
      if (activeToken != null && activeToken.isNotEmpty) {
        request.headers.set(HttpHeaders.authorizationHeader, 'Bearer $activeToken');
      }

      final boundary = '----SunseaBoundary${DateTime.now().microsecondsSinceEpoch}';
      request.headers.set(
        HttpHeaders.contentTypeHeader,
        'multipart/form-data; boundary=$boundary',
      );

      final rawFileName = file.uri.pathSegments.isNotEmpty
          ? file.uri.pathSegments.last
          : 'cheque.jpg';
      final fileName = rawFileName.replaceAll('"', '');
      final ext = fileName.contains('.') ? fileName.split('.').last.toLowerCase() : 'jpg';
      final resolvedContentType = contentType ??
          switch (ext) {
            'png' => 'image/png',
            'webp' => 'image/webp',
            _ => 'image/jpeg',
          };

      final fileBytes = await file.readAsBytes();
      final builder = BytesBuilder(copy: false);
      builder.add(utf8.encode(
        '--$boundary\r\n'
        'Content-Disposition: form-data; name="$fieldName"; filename="$fileName"\r\n'
        'Content-Type: $resolvedContentType\r\n\r\n',
      ));
      builder.add(fileBytes);
      builder.add(utf8.encode('\r\n--$boundary--\r\n'));

      final bodyBytes = builder.takeBytes();
      request.contentLength = bodyBytes.length;

      debugPrint(
        '🚀 [API Multipart] POST $uri (file=${fileBytes.length} bytes, payload=${bodyBytes.length} bytes)',
      );

      const chunkSize = 32 * 1024;
      for (var offset = 0; offset < bodyBytes.length; offset += chunkSize) {
        final end = (offset + chunkSize < bodyBytes.length)
            ? offset + chunkSize
            : bodyBytes.length;
        request.add(bodyBytes.sublist(offset, end));
        await request.flush().timeout(requestTimeout);
      }

      debugPrint('⏳ [API Multipart] Upload body sent, waiting for server response...');

      final response = await request.close().timeout(requestTimeout);
      final responseBody = await response.transform(utf8.decoder).join();
      return _parseHttpResponse(response, responseBody);
    } on SocketException catch (e) {
      throw ApiException('Network unreachable (${e.message})');
    } on TimeoutException {
      throw ApiException('Upload timed out to $targetBaseUrl');
    } on FormatException {
      throw ApiException('Invalid response format from server');
    } finally {
      client.close();
    }
  }

  dynamic _parseHttpResponse(HttpClientResponse response, String responseBody) {
    debugPrint('📥 [API Response] Status Code: ${response.statusCode}');
    debugPrint('📄 [Response Body] $responseBody');

    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (responseBody.isEmpty) return null;
      return jsonDecode(responseBody);
    }

    String errorMsg = 'HTTP ${response.statusCode}: ${response.reasonPhrase}';
    try {
      if (responseBody.isNotEmpty) {
        final errorJson = jsonDecode(responseBody);
        if (errorJson is Map<String, dynamic>) {
          if (errorJson['errors'] is List &&
              (errorJson['errors'] as List).isNotEmpty) {
            final firstErr = errorJson['errors'][0];
            if (firstErr is Map && firstErr['message'] != null) {
              errorMsg = firstErr['message'].toString();
            }
          } else if (errorJson['message'] != null) {
            errorMsg = errorJson['message'].toString();
          } else if (errorJson['error'] != null) {
            errorMsg = errorJson['error'].toString();
          }
        }
      }
    } catch (_) {}
    throw ApiException(errorMsg, response.statusCode);
  }
}

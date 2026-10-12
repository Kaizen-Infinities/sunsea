import 'dart:async';
import 'dart:convert';
import 'dart:io';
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

  /// Candidate URLs in priority order:
  /// 1. Configured custom IP (e.g. Wi-Fi IP or custom set in UI)
  /// 2. Android Emulator (10.0.2.2)
  /// 3. USB ADB Reverse (127.0.0.1)
  /// 4. Localhost (localhost)
  List<String> get _candidateUrls {
    if (_customBaseUrl != null) {
      return [_customBaseUrl];
    }
    final list = <String>[];
    if (_cachedWorkingBaseUrl != null) {
      list.add(_cachedWorkingBaseUrl!);
    }

    final primary = ApiConstants.baseUrl;
    final usbUrl = 'http://127.0.0.1:${ApiConstants.serverPort}/api';
    final localhostUrl = 'http://localhost:${ApiConstants.serverPort}/api';
    final emulatorUrl = 'http://10.0.2.2:${ApiConstants.serverPort}/api';

    // If user configured a specific Wi-Fi IP, try that first.
    // Otherwise try USB ADB reverse loopback (127.0.0.1) first.
    if (ApiConstants.serverIp != '127.0.0.1' &&
        ApiConstants.serverIp != 'localhost') {
      if (!list.contains(primary)) list.add(primary);
      if (!list.contains(usbUrl)) list.add(usbUrl);
      if (!list.contains(localhostUrl)) list.add(localhostUrl);
    } else {
      if (!list.contains(usbUrl)) list.add(usbUrl);
      if (!list.contains(localhostUrl)) list.add(localhostUrl);
      if (!list.contains(primary)) list.add(primary);
    }

    if (!list.contains(emulatorUrl)) list.add(emulatorUrl);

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

  /// Sends request with automatic smart failover
  Future<dynamic> _sendWithFallback(
    String method,
    String endpoint, {
    Map<String, String>? headers,
    Map<String, dynamic>? body,
  }) async {
    final candidates = _candidateUrls;
    ApiException? lastError;

    for (final candidate in candidates) {
      try {
        debugPrint('🔄 [API] Trying backend URL: $candidate$endpoint');
        final result = await _executeRequest(
          candidate,
          method,
          endpoint,
          headers: headers,
          body: body,
          requestTimeout: timeout,
        );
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
          'Unable to reach backend on port ${ApiConstants.serverPort}.\n'
          '• If USB: run `adb reverse tcp:5000 tcp:5000` on your PC.\n'
          '• If Wi-Fi: set your PC\'s Wi-Fi IP in server settings.\n'
          '• If Android Emulator: use 10.0.2.2.',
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
    final client = HttpClient();
    client.connectionTimeout = const Duration(milliseconds: 2500);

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

      debugPrint('📥 [API Response] Status Code: ${response.statusCode}');
      debugPrint('📄 [Response Body] $responseBody');

      if (response.statusCode >= 200 && response.statusCode < 300) {
        if (responseBody.isEmpty) return null;
        return jsonDecode(responseBody);
      } else {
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
}

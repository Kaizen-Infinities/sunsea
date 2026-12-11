import 'dart:io';
import 'package:flutter/foundation.dart';
import '../core/constants/api_constants.dart';
import '../core/network/api_client.dart';
import '../models/daily_entry_model.dart';
import '../models/user_model.dart';
import 'auth_service.dart';

/// Service responsible for fetching and updating Real Daily Route & Collection Sheet entries.
/// Backend Endpoints:
/// - GET  /api/sales-reps/:id/daily-entries?date=YYYY-MM-DD
/// - POST /api/sales-reps/:id/daily-entries
/// - DELETE /api/sales-reps/:id/daily-entries/:entryId
class DailyRouteService {
  /// Broadcasts whenever daily entries, collections, reminders, or handovers
  /// are saved/updated/deleted so active listeners (like Dashboard) refresh immediately.
  static final ValueNotifier<int> dataVersion = ValueNotifier<int>(0);
  static void notifyDataChanged() => dataVersion.value++;

  final ApiClient _apiClient;
  bool _isSaving = false;

  DailyRouteService({ApiClient? apiClient}) : _apiClient = apiClient ?? ApiClient();

  /// Whether a saveDailyEntries submission is currently active.
  bool get isSaving => _isSaving;

  /// Resolves the actual logged-in sales rep ID dynamically, avoiding hardcoded IDs.
  Future<String> resolveEffectiveRepId({
    String? repId,
    UserModel? user,
    String? token,
  }) async {
    if (repId != null && repId.trim().isNotEmpty) {
      return repId.trim();
    }

    final activeUser = user ?? AuthService.currentLoggedInUser;
    if (activeUser?.salesRepId != null && activeUser!.salesRepId!.trim().isNotEmpty) {
      return activeUser.salesRepId!.trim();
    }

    final effectiveToken = token ??
        activeUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    String? empId = activeUser?.employeeId;
    String? userEmail = activeUser?.email.toLowerCase().trim();
    String? userName = activeUser?.name.toLowerCase().trim();

    // If employeeId wasn't included in login response, resolve it from /employees/me
    if ((empId == null || empId.isEmpty) &&
        effectiveToken != null &&
        effectiveToken.isNotEmpty) {
      try {
        final meRes = await _apiClient.get(ApiConstants.employeesMe);
        if (meRes is Map<String, dynamic>) {
          final meData = meRes['data'] is Map<String, dynamic>
              ? meRes['data'] as Map<String, dynamic>
              : meRes;
          final resolvedEmpId = meData['id']?.toString();
          if (resolvedEmpId != null && resolvedEmpId.isNotEmpty) {
            empId = resolvedEmpId;
          }
          final meEmail = meData['email']?.toString().toLowerCase().trim();
          if (meEmail != null && meEmail.isNotEmpty) {
            userEmail = meEmail;
          }
          final meName = meData['fullName']?.toString().toLowerCase().trim();
          if (meName != null && meName.isNotEmpty) {
            userName = meName;
          }
        }
      } catch (e) {
        debugPrint('⚠️ [DailyRouteService] Could not fetch /employees/me: $e');
      }
    }

    // Resolve dynamically from /sales-reps endpoint (strictly matching this user)
    try {
      final response = await _apiClient.get('/sales-reps?pageSize=100');
      if (response is Map<String, dynamic>) {
        final data = response['data'];
        List<dynamic> repList = [];
        if (data is Map<String, dynamic> && data['data'] is List) {
          repList = data['data'] as List;
        } else if (data is List) {
          repList = data;
        }

        if (repList.isNotEmpty) {
          Map<String, dynamic>? matchedRep;
          for (final item in repList) {
            if (item is Map<String, dynamic>) {
              final repEmpId = item['employeeId']?.toString();
              final empObj = item['employee'] as Map<String, dynamic>?;
              final empObjId = empObj?['id']?.toString();
              final empEmail = empObj?['email']?.toString().toLowerCase().trim();
              final empName = empObj?['fullName']?.toString().toLowerCase().trim();

              if (empId != null &&
                  empId.isNotEmpty &&
                  (repEmpId == empId || empObjId == empId)) {
                matchedRep = item;
                break;
              }
              if (userEmail != null &&
                  userEmail.isNotEmpty &&
                  empEmail == userEmail) {
                matchedRep = item;
                break;
              }
              if (userName != null &&
                  userName.isNotEmpty &&
                  empName == userName) {
                matchedRep = item;
                break;
              }
            }
          }

          final resolvedId = matchedRep?['id']?.toString();
          if (resolvedId != null && resolvedId.isNotEmpty) {
            debugPrint('🎯 [DailyRouteService] Dynamically resolved Sales Rep ID: $resolvedId');
            return resolvedId;
          }
        }
      }
    } catch (e) {
      debugPrint('⚠️ [DailyRouteService] Error resolving dynamic sales rep ID: $e');
    }

    return '';
  }

  /// Fetches daily entries & collection sheet for the sales rep.
  Future<DailyEntriesData> fetchDailyEntries({
    String? repId,
    String? date,
    String? token,
    UserModel? user,
  }) async {
    final effectiveToken = token ??
        user?.token ??
        AuthService.currentLoggedInUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    final effectiveRepId = await resolveEffectiveRepId(
      repId: repId,
      user: user,
      token: effectiveToken,
    );

    if (effectiveRepId.isEmpty) {
      throw ApiException('Sales Representative profile not found for this account.');
    }

    final effectiveDate = (date != null && date.trim().isNotEmpty)
        ? date.trim()
        : DateTime.now().toIso8601String().split('T')[0];

    final primaryEndpoint = ApiConstants.salesRepDailyEntries(effectiveRepId, date: effectiveDate);

    debugPrint('🗺️ [DailyRouteService] Fetching daily entries from $primaryEndpoint...');
    final response = await _apiClient.get(primaryEndpoint);

    if (response is Map<String, dynamic>) {
      final payload = response['data'] is Map<String, dynamic>
          ? response['data'] as Map<String, dynamic>
          : response;

      if (payload.containsKey('entries') || payload.containsKey('summary')) {
        final data = DailyEntriesData.fromJson(payload);
        debugPrint('✅ [DailyRouteService] Successfully loaded ${data.entries.length} entries for $effectiveDate');
        return data;
      }
    }

    throw ApiException('Unexpected response format from server.');
  }

  /// Saves / submits daily entries to the backend.
  /// Endpoint: POST /api/sales-reps/:id/daily-entries
  ///
  /// Prevents duplicate submissions, validates fields, and returns typed DailyEntriesData.
  Future<DailyEntriesData> saveDailyEntries({
    String? repId,
    required String date,
    required List<Map<String, dynamic>> entries,
    String? token,
    UserModel? user,
  }) async {
    if (_isSaving) {
      throw ApiException('A submission is already in progress. Please wait.');
    }

    final trimmedDate = date.trim();
    final datePattern = RegExp(r'^\d{4}-\d{2}-\d{2}$');
    if (!datePattern.hasMatch(trimmedDate)) {
      throw ApiException('Invalid date format ($date). Must be YYYY-MM-DD.');
    }
    if (entries.isEmpty) {
      throw ApiException('Please provide at least one route or collection entry.');
    }

    // Validate each entry customerId and cheque requirements
    for (int i = 0; i < entries.length; i++) {
      final e = entries[i];
      final custId = e['customerId']?.toString().trim();
      if (custId == null || custId.isEmpty) {
        throw ApiException('Entry #${i + 1} has an empty customerId.');
      }
      final mode = e['paymentMode']?.toString().trim().toUpperCase();
      final amount = (e['collectedAmount'] is num)
          ? (e['collectedAmount'] as num).toDouble()
          : double.tryParse(e['collectedAmount']?.toString() ?? '0') ?? 0.0;
      if (mode == 'CHEQUE' && amount > 0) {
        final ref = e['referenceNo']?.toString().trim() ?? '';
        final photoUrl = e['chequePhotoUrl']?.toString().trim() ?? '';
        if (ref.isEmpty) {
          throw ApiException('Cheque reference number is required.');
        }
        if (photoUrl.isEmpty) {
          throw ApiException('Cheque photo upload is required for cheque payments.');
        }
      }
    }

    _isSaving = true;

    final effectiveToken = token ??
        user?.token ??
        AuthService.currentLoggedInUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    try {
      final effectiveRepId = await resolveEffectiveRepId(
        repId: repId,
        user: user,
        token: effectiveToken,
      );

      final endpoint = '/sales-reps/$effectiveRepId/daily-entries';
      final payload = {
        'date': trimmedDate,
        'entries': entries,
      };

      debugPrint('📤 [DailyRouteService] Saving ${entries.length} daily entries to $endpoint...');
      final response = await _apiClient.post(endpoint, body: payload);

      if (response is Map<String, dynamic>) {
        final dataJson = response['data'] is Map<String, dynamic>
            ? response['data'] as Map<String, dynamic>
            : response;
        final result = DailyEntriesData.fromJson(dataJson);
        debugPrint(
            '✅ [DailyRouteService] Saved successfully: ${result.summary.formattedTotalCollected} collected, '
            '${result.summary.totalVisits} visits, ${result.summary.totalReminders} reminders');
        notifyDataChanged();
        return result;
      }

      throw ApiException('Unexpected response format from server');
    } on ApiException {
      rethrow;
    } catch (e) {
      debugPrint('⚠️ [DailyRouteService] saveDailyEntries unexpected error: $e');
      throw ApiException(e.toString());
    } finally {
      _isSaving = false;
    }
  }

  /// Uploads a customer's cheque photo to the backend (multipart/form-data).
  /// Endpoint: POST /api/sales-reps/:id/daily-entries/upload-cheque
  Future<({String url, String fileId})> uploadChequePhoto({
    String? repId,
    required File file,
    String? token,
    UserModel? user,
  }) async {
    if (!await file.exists()) {
      throw ApiException('Selected cheque image file does not exist.');
    }
    final fileSize = await file.length();
    if (fileSize <= 0) {
      throw ApiException('Selected cheque image file is empty.');
    }
    if (fileSize > 5 * 1024 * 1024) {
      throw ApiException('Cheque photo must be 5 MB or smaller.');
    }

    final pathLower = file.path.toLowerCase();
    final String contentType;
    if (pathLower.endsWith('.jpg') || pathLower.endsWith('.jpeg')) {
      contentType = 'image/jpeg';
    } else if (pathLower.endsWith('.png')) {
      contentType = 'image/png';
    } else if (pathLower.endsWith('.webp')) {
      contentType = 'image/webp';
    } else {
      throw ApiException('Only JPG, PNG, or WEBP images are allowed.');
    }

    final effectiveToken = token ??
        user?.token ??
        AuthService.currentLoggedInUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    final resolvedRepId = await resolveEffectiveRepId(
      repId: repId,
      user: user,
      token: effectiveToken,
    );
    final effectiveRepId = resolvedRepId.trim().isNotEmpty
        ? resolvedRepId.trim()
        : ApiConstants.chequeUploadFallbackRepId;
    final endpoint = ApiConstants.salesRepUploadCheque(effectiveRepId);
    debugPrint('📤 [DailyRouteService] Uploading cheque photo to ${_apiClient.baseUrl}$endpoint');

    try {
      final response = await _apiClient.postMultipart(
        endpoint,
        fieldName: 'chequePhoto',
        file: file,
        contentType: contentType,
      );

      if (response is Map<String, dynamic>) {
        final data = response['data'] is Map<String, dynamic>
            ? response['data'] as Map<String, dynamic>
            : response;
        final url = data['url']?.toString().trim() ?? '';
        final fileId = data['fileId']?.toString().trim() ?? '';
        if (url.isNotEmpty) {
          debugPrint('✅ [DailyRouteService] Uploaded cheque photo: $url');
          return (url: url, fileId: fileId);
        }
      }
    } on ApiException catch (e) {
      if (e.statusCode == 404) {
        throw ApiException(
          '${e.message} (POST ${_apiClient.baseUrl}$endpoint)',
          e.statusCode,
        );
      }
      rethrow;
    }

    throw ApiException('Cheque photo upload succeeded but returned an unexpected response.');
  }

  /// Helper method for submitting a single customer collection or follow-up entry.
  Future<DailyEntriesData> saveSingleCustomerEntry({
    String? entryId,
    String? repId,
    required String date,
    required String customerId,
    double collectedAmount = 0.0,
    String paymentMode = 'CASH',
    String? referenceNo,
    String? chequePhotoUrl,
    String? chequePhotoFileId,
    String? promisedDate,
    String? remarks,
    String status = 'COMPLETED',
    String? token,
    UserModel? user,
  }) async {
    final normalizedMode = normalizePaymentMode(paymentMode);

    final entryMap = <String, dynamic>{
      if (entryId != null && entryId.trim().isNotEmpty) 'id': entryId.trim(),
      'customerId': customerId.trim(),
      'collectedAmount': collectedAmount >= 0 ? collectedAmount : 0.0,
      'paymentMode': normalizedMode,
      'referenceNo': (referenceNo != null && referenceNo.trim().isNotEmpty) ? referenceNo.trim() : '',
      if (chequePhotoUrl != null && chequePhotoUrl.trim().isNotEmpty)
        'chequePhotoUrl': chequePhotoUrl.trim(),
      if (chequePhotoFileId != null && chequePhotoFileId.trim().isNotEmpty)
        'chequePhotoFileId': chequePhotoFileId.trim(),
      'promisedDate': (promisedDate != null && promisedDate.trim().isNotEmpty) ? promisedDate.trim() : null,
      'remarks': (remarks != null && remarks.trim().isNotEmpty) ? remarks.trim() : '',
      'status': status,
    };

    return saveDailyEntries(
      repId: repId,
      date: date,
      entries: [entryMap],
      token: token,
      user: user,
    );
  }

  /// Normalizes UI payment mode labels to backend enum values:
  /// ["CASH", "CHEQUE", "UPI", "BANK_TRANSFER", "FOLLOWUP_ONLY"]
  static String normalizePaymentMode(String mode) {
    final m = mode.trim().toUpperCase();
    if (m.contains('UPI') || m.contains('GPAY') || m.contains('PHONEPE')) {
      return 'UPI';
    }
    if (m.contains('CHEQUE') || m.contains('CHECK')) {
      return 'CHEQUE';
    }
    if (m.contains('BANK') || m.contains('NEFT') || m.contains('RTGS') || m.contains('TRANSFER')) {
      return 'BANK_TRANSFER';
    }
    if (m.contains('FOLLOW') || m.contains('DELAY') || m.contains('NONE')) {
      return 'FOLLOWUP_ONLY';
    }
    return 'CASH';
  }

  /// Fetches the sales rep's active follow-up / reminder entries.
  /// Endpoint: GET /api/sales-reps/:id/reminders
  Future<List<DailyEntryItem>> fetchReminders({
    String? repId,
    String? token,
    UserModel? user,
  }) async {
    final effectiveToken = token ??
        user?.token ??
        AuthService.currentLoggedInUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    final effectiveRepId = await resolveEffectiveRepId(
      repId: repId,
      user: user,
      token: effectiveToken,
    );

    final endpoint = ApiConstants.salesRepReminders(effectiveRepId);
    try {
      debugPrint('🔔 [DailyRouteService] Fetching reminders from $endpoint...');
      final response = await _apiClient.get(endpoint);

      final reminders = <DailyEntryItem>[];
      if (response is Map<String, dynamic> && response['data'] is List) {
        for (final item in response['data'] as List) {
          if (item is Map<String, dynamic>) {
            reminders.add(DailyEntryItem.fromJson(item));
          }
        }
      }
      debugPrint('✅ [DailyRouteService] Successfully loaded ${reminders.length} reminders');
      return reminders;
    } catch (e) {
      debugPrint('⚠️ [DailyRouteService] fetchReminders error: $e');
      rethrow;
    }
  }

  /// Deletes a daily entry from the route sheet.
  /// Endpoint: DELETE /api/sales-reps/:id/daily-entries/:entryId
  Future<void> deleteDailyEntry({
    required String repId,
    required String entryId,
    String? token,
    UserModel? user,
  }) async {
    final effectiveToken = token ??
        user?.token ??
        AuthService.currentLoggedInUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    final endpoint = ApiConstants.salesRepDeleteDailyEntry(repId, entryId);
    try {
      debugPrint('🗑️ [DailyRouteService] Deleting daily entry from $endpoint...');
      await _apiClient.delete(endpoint);
      notifyDataChanged();
    } catch (e) {
      debugPrint('⚠️ [DailyRouteService] deleteDailyEntry error: $e');
      rethrow;
    }
  }

  /// Marks a follow-up reminder as resolved / closed.
  /// Endpoint: PUT /api/sales-reps/:id/reminders/:entryId/resolve
  Future<void> resolveReminder({
    required String repId,
    required String entryId,
    String? token,
    UserModel? user,
  }) async {
    final effectiveToken = token ??
        user?.token ??
        AuthService.currentLoggedInUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    final endpoint = ApiConstants.salesRepResolveReminder(repId, entryId);
    try {
      debugPrint('✅ [DailyRouteService] Resolving reminder via $endpoint...');
      await _apiClient.put(endpoint);
      notifyDataChanged();
    } catch (e) {
      debugPrint('⚠️ [DailyRouteService] resolveReminder error: $e');
      rethrow;
    }
  }
}

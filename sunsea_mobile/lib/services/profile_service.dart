import 'package:flutter/foundation.dart';
import '../core/constants/api_constants.dart';
import '../core/network/api_client.dart';
import '../models/employee_profile_model.dart';
import '../models/user_model.dart';

/// Service for fetching dynamic Employee Profile from the backend.
class ProfileService {
  final ApiClient _apiClient;

  ProfileService({ApiClient? apiClient}) : _apiClient = apiClient ?? ApiClient();

  /// Fetches profile for currently authenticated user via GET /employees/me
  Future<EmployeeProfileModel> fetchMyProfile({
    UserModel? fallbackUser,
    String? token,
  }) async {
    final effectiveToken = token ?? fallbackUser?.token;
    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    try {
      debugPrint('👤 [ProfileService] Fetching profile from ${ApiConstants.employeesMe} (token: ${effectiveToken != null ? "exists" : "none"})...');
      final response = await _apiClient.get(ApiConstants.employeesMe);

      if (response is Map<String, dynamic>) {
        if (response['success'] == true && response['data'] is Map<String, dynamic>) {
          return EmployeeProfileModel.fromJson(response['data'] as Map<String, dynamic>);
        } else if (response['data'] is Map<String, dynamic>) {
          return EmployeeProfileModel.fromJson(response['data'] as Map<String, dynamic>);
        } else if (response.containsKey('empCode') || response.containsKey('fullName')) {
          return EmployeeProfileModel.fromJson(response);
        }
      }
    } catch (e) {
      debugPrint('⚠️ [ProfileService] Primary /employees/me failed: $e, trying /profile fallback...');
      try {
        final fallbackResponse = await _apiClient.get('/profile');
        if (fallbackResponse is Map<String, dynamic> && fallbackResponse['data'] is Map<String, dynamic>) {
          return EmployeeProfileModel.fromJson(fallbackResponse['data'] as Map<String, dynamic>);
        }
      } catch (fallbackError) {
        debugPrint('⚠️ [ProfileService] Fallback /profile also failed: $fallbackError');
      }
    }

    // Return fallback model constructed from logged-in user credentials
    debugPrint('ℹ️ [ProfileService] Using cached/user fallback profile data');
    return EmployeeProfileModel.fromUser(fallbackUser);
  }
}

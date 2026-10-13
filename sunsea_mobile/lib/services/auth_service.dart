import 'package:flutter/foundation.dart';
import '../core/constants/api_constants.dart';
import '../core/network/api_client.dart';
import '../models/user_model.dart';
import 'daily_route_service.dart';

/// Authentication service for logging in, managing sessions, and password recovery.
class AuthService {
  final ApiClient _apiClient;
  UserModel? _currentUser;
  static UserModel? currentLoggedInUser;

  AuthService({ApiClient? apiClient}) : _apiClient = apiClient ?? ApiClient();

  ApiClient get apiClient => _apiClient;
  UserModel? get currentUser => _currentUser ?? currentLoggedInUser;
  bool get isAuthenticated =>
      currentUser != null && (currentUser?.token?.isNotEmpty ?? false);

  /// Authenticates user credentials with the Node.js Express backend.
  /// Accepts both email (admin@sunsea.in) and username (admin).
  Future<UserModel> login(String emailOrUsername, String password) async {
    final sanitizedInput = emailOrUsername.trim();

    final response = await _apiClient.post(
      ApiConstants.login,
      body: {
        'username': sanitizedInput,
        'email': sanitizedInput.contains('@')
            ? sanitizedInput
            : '$sanitizedInput@sunsea.in',
        'password': password,
      },
    );

    if (response is Map<String, dynamic> && response['success'] == true) {
      final user = UserModel.fromApiResponse(response);

      // Verify that the user has Sales Representative privileges
      if (!user.isSalesRepresentative) {
        await logout();
        final currentRole =
            user.role?.trim().isNotEmpty == true ? user.role! : 'Unassigned';
        throw ApiException(
          'Access Denied: Only Sales Representatives are authorized to log in. Your account role is "$currentRole".',
          403,
        );
      }

      _currentUser = user;
      currentLoggedInUser = user;
      _apiClient.setAuthToken(user.token);

      // Dynamically resolve sales rep profile for this logged in user
      try {
        final dailyRouteService = DailyRouteService(apiClient: _apiClient);
        final resolvedId = await dailyRouteService.resolveEffectiveRepId(user: user);
        if (resolvedId.isNotEmpty) {
          _currentUser = user.copyWith(salesRepId: resolvedId);
          currentLoggedInUser = _currentUser;
        }
      } catch (err) {
        debugPrint('ℹ️ [AuthService] Sales rep resolution: $err');
      }

      return _currentUser!;
    } else {
      final msg = response is Map ? response['message']?.toString() : null;
      throw ApiException(msg ?? 'Login failed. Please check credentials.');
    }
  }

  /// Sends a 6-digit OTP to the user's email for password reset.
  Future<String> sendPasswordResetOtp(String email) async {
    final response = await _apiClient.post(
      ApiConstants.sendOtp,
      body: {'email': email.trim()},
    );
    if (response is Map<String, dynamic>) {
      return response['message']?.toString() ??
          'OTP sent to your email. Valid for 5 minutes.';
    }
    throw ApiException('Failed to send OTP. Please try again.');
  }

  /// Verifies the 6-digit OTP sent to the user's email.
  Future<void> verifyPasswordResetOtp(String email, String otp) async {
    final response = await _apiClient.post(
      ApiConstants.verifyOtp,
      body: {'email': email.trim(), 'otp': otp.trim()},
    );
    if (response is Map<String, dynamic> &&
        response['data']?['valid'] == true) {
      return;
    }
    final msg = (response is Map<String, dynamic>)
        ? response['message']?.toString()
        : null;
    throw ApiException(msg ?? 'OTP verification failed. Please try again.');
  }

  /// Resets the user password using a verified OTP.
  Future<String> resetPasswordWithOtp(
      String email, String otp, String newPassword) async {
    final response = await _apiClient.post(
      ApiConstants.resetPasswordOtp,
      body: {
        'email': email.trim(),
        'otp': otp.trim(),
        'newPassword': newPassword,
      },
    );
    if (response is Map<String, dynamic>) {
      return response['message']?.toString() ??
          'Password reset successfully! You can now log in.';
    }
    throw ApiException('Password reset failed. Please try again.');
  }

  /// Force change password for first-time login users.
  Future<String> forceChangePassword(String newPassword) async {
    final response = await _apiClient.post(
      ApiConstants.forceChangePassword,
      body: {'newPassword': newPassword},
    );
    if (response is Map<String, dynamic>) {
      return response['message']?.toString() ??
          'Password updated successfully. Please log in with your new password.';
    }
    throw ApiException('Failed to update password. Please try again.');
  }

  /// Change password for an already logged-in user.
  Future<String> changePassword(
      String oldPassword, String newPassword) async {
    final response = await _apiClient.post(
      ApiConstants.changePasswordEndpoint,
      body: {'oldPassword': oldPassword, 'newPassword': newPassword},
    );
    if (response is Map<String, dynamic>) {
      return response['message']?.toString() ?? 'Password changed successfully.';
    }
    throw ApiException('Password change failed. Please try again.');
  }

  /// Logs out the currently authenticated user from the active session on the backend
  /// (POST /api/auth/logout) and clears local authentication session.
  Future<bool> logout({String? token}) async {
    final effectiveToken = token ??
        _currentUser?.token ??
        currentLoggedInUser?.token ??
        _apiClient.authToken ??
        ApiClient.globalAuthToken;

    debugPrint('🚪 [AuthService] Initiating single session logout...');
    debugPrint('🔑 [AuthService] Token available: ${effectiveToken != null && effectiveToken.isNotEmpty}');

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
      try {
        debugPrint('📤 [AuthService] Sending POST ${ApiConstants.logout} to backend...');
        final res = await _apiClient.post(ApiConstants.logout);
        debugPrint('✅ [AuthService] Backend responded: $res');
      } catch (e) {
        debugPrint('⚠️ [AuthService] Backend logout error: $e');
      }
    } else {
      debugPrint('⚠️ [AuthService] No active token found in session! Cannot call backend logout without token.');
    }

    _currentUser = null;
    currentLoggedInUser = null;
    _apiClient.setAuthToken(null);
    ApiClient.setGlobalAuthToken(null);
    return true;
  }

  /// Logs out the user from all active sessions / devices on the backend
  /// (POST /api/auth/logout-all-sessions) and clears local authentication session.
  Future<bool> logoutAllSessions({String? token}) async {
    final effectiveToken = token ??
        _currentUser?.token ??
        currentLoggedInUser?.token ??
        _apiClient.authToken ??
        ApiClient.globalAuthToken;

    debugPrint('🚪 [AuthService] Initiating ALL sessions logout...');
    debugPrint('🔑 [AuthService] Token available: ${effectiveToken != null && effectiveToken.isNotEmpty}');

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
      try {
        debugPrint('📤 [AuthService] Sending POST ${ApiConstants.logoutAllSessions} to backend...');
        final res = await _apiClient.post(ApiConstants.logoutAllSessions);
        debugPrint('✅ [AuthService] Backend responded: $res');
      } catch (e) {
        debugPrint('⚠️ [AuthService] Backend logout-all error: $e');
      }
    } else {
      debugPrint('⚠️ [AuthService] No active token found in session! Cannot call backend logout without token.');
    }

    _currentUser = null;
    currentLoggedInUser = null;
    _apiClient.setAuthToken(null);
    ApiClient.setGlobalAuthToken(null);
    return true;
  }
}

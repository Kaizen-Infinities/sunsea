/// Network configuration and API endpoints matching the Sunsea Node.js backend.
class ApiConstants {
  ApiConstants._();

  /// Server IP / Host Configuration:
  /// - Real Phone (Wi-Fi): Your PC's local IP address (e.g. '192.168.1.18')
  /// - Real Phone (USB with ADB reverse): 'localhost'
  /// - Android Emulator: '10.0.2.2'
  /// - Windows / Web: 'localhost'
  static String serverIp = '127.0.0.1';
  static int serverPort = 5000;
  static String apiVersion = '';

  static String get baseUrl {
    if (apiVersion.isNotEmpty) {
      return 'http://$serverIp:$serverPort/api/$apiVersion';
    }
    return 'http://$serverIp:$serverPort/api';
  }

  /// Helper to update server host dynamically from the UI
  static void updateServerConfig({String? ip, int? port, String? version}) {
    if (ip != null && ip.trim().isNotEmpty) {
      serverIp = ip.trim();
    }
    if (port != null && port > 0) {
      serverPort = port;
    }
    if (version != null && version.trim().isNotEmpty) {
      apiVersion = version.trim();
    }
  }

  // Auth endpoints (Resolves strictly to http://localhost:5000/api/auth/...)
  static const String login = '/auth/login';
  static const String logout = '/auth/logout';
  static const String logoutAllSessions = '/auth/logout-all-sessions';
  static const String sendOtp = '/auth/password-reset/send-otp';
  static const String verifyOtp = '/auth/password-reset/verify-otp';
  static const String resetPasswordOtp = '/auth/password-reset/reset-otp';
  static const String forceChangePassword = '/auth/force-change-password';
  static const String changePasswordEndpoint = '/auth/change-password';

  /// Full Login API URL (http://localhost:5000/api/auth/login)
  static String get fullLoginUrl => '$baseUrl$login';

  // Employee profile endpoints
  static const String employeesMe = '/employees/me';

  // Sales Rep customer endpoints
  static const String salesRepsMyCustomers = '/sales-reps/my-customers';

  // Sanjay Sales Rep ID & In-Hand Cash Balance endpoint
  static const String sanjaySalesRepId = '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f';
  static String salesRepInHandBalance(String repId) => '/sales-reps/$repId/in-hand-balance';
  static String salesRepHandovers(String repId) => '/sales-reps/$repId/handovers';

  // Daily Route & Collection Sheet endpoints (/daily-entries)
  static String salesRepDailyEntries(String repId, {String? date}) {
    if (date != null && date.trim().isNotEmpty) {
      return '/sales-reps/$repId/daily-entries?date=${date.trim()}';
    }
    return '/sales-reps/$repId/daily-entries';
  }
  static String salesRepDeleteDailyEntry(String repId, String entryId) =>
      '/sales-reps/$repId/daily-entries/$entryId';

  // Sales Rep Reminders endpoint (active follow-up / reminder entries)
  static String salesRepReminders(String repId) => '/sales-reps/$repId/reminders';
  static String salesRepResolveReminder(String repId, String entryId) =>
      '/sales-reps/$repId/reminders/$entryId/resolve';
}

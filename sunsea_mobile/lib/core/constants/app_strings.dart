/// Application string constants used throughout Sunsea Mobile.
class AppStrings {
  AppStrings._();

  // General App & Banner
  static const String appName = 'Sunsea ERP';
  static const String welcomeToSunsea = 'Welcome to\nSun Sea ERP';
  static const String erpSubtitle =
      'Empowering your manufacturing journey. Gain complete control over your production, inventory, and supply chain from a single, intelligent platform.';
  static const String copyright = '© 2026 Sunsea ERP. All rights reserved.';

  // Auth - Login
  static const String welcomeBack = 'Welcome Back!';
  static const String loginSubtitle =
      'Sign in to your account to continue managing operations.';
  static const String usernameOrEmailLabel = 'USERNAME OR EMAIL';
  static const String usernameOrEmailHint = 'rep@sunsea.com';
  static const String emailLabel = 'Email Address';
  static const String emailHint = 'Enter your email';
  static const String passwordLabel = 'PASSWORD';
  static const String passwordHint = '••••••••';
  static const String forgotPassword = 'Forgot password?';
  static const String loginButton = 'Login Now';
  static const String signingIn = 'Signing in...';
  static const String dontHaveAccount = "Don't have an account?";
  static const String signUp = 'Sign Up';

  // Auth - Forgot Password
  static const String resetPasswordTitle = 'Reset Password';
  static const String resetPasswordSubtitle =
      'Enter your registered email address and we will send you a link to reset your password.';
  static const String sendResetLink = 'Send Reset Link';
  static const String backToLogin = 'Back to Login';
  static const String resetLinkSent =
      'Password reset link sent to your email!';

  // Auth - OTP / Change / Force Change Password
  static const String otpLabel = 'OTP';
  static const String otpHint = '••••••';
  static const String sendOtp = 'Send OTP';
  static const String verifyOtp = 'Verify OTP';
  static const String resendOtp = "Didn't receive the code? Resend OTP";
  static const String currentPasswordLabel = 'CURRENT PASSWORD';
  static const String newPasswordLabel = 'NEW PASSWORD';
  static const String confirmPasswordLabel = 'CONFIRM NEW PASSWORD';
  static const String updatePassword = 'Update Password';
  static const String changePasswordTitle = 'Change Password';
  static const String forceChangePasswordTitle = 'Set a New Password';
  static const String forceChangePasswordSubtitle =
      'For your account\'s security, you must set a new password before continuing.';

  // Validation
  static const String emailRequired = 'Email is required';
  static const String invalidEmail = 'Please enter a valid email address';
  static const String passwordRequired = 'Password is required';
  static const String passwordTooShort =
      'Password must be at least 6 characters';
  static const String otpRequired = 'Enter the 6-digit OTP';
  static const String otpInvalidLength = 'OTP must be 6 digits';
  static const String passwordsDoNotMatch = 'Passwords do not match';
  static const String currentPasswordRequired = 'Current password is required';

  // Dashboard
  static const String dashboardTitle = 'Dashboard';
  static const String welcomeUser = 'Welcome,';
  static const String logout = 'Log Out';
  static const String logoutConfirmTitle = 'Confirm Logout';
  static const String logoutConfirmMessage =
      'Are you sure you want to log out?';
  static const String cancel = 'Cancel';
}

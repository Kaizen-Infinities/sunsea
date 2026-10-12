import 'package:flutter/material.dart';
import '../../../core/constants/app_strings.dart';
import '../../../core/routes/app_routes.dart';
import '../../../services/auth_service.dart';

/// State and logic controller for the Login screen.
class LoginController extends ChangeNotifier {
  final AuthService _authService;

  final TextEditingController emailController =
      TextEditingController(text: 'sanjay');
  final TextEditingController passwordController =
      TextEditingController(text: 'Sanjay@123');
  final GlobalKey<FormState> formKey = GlobalKey<FormState>();

  bool _isLoading = false;
  bool _obscurePassword = true;
  String? _errorMessage;

  LoginController({AuthService? authService})
      : _authService = authService ?? AuthService();

  bool get isLoading => _isLoading;
  bool get obscurePassword => _obscurePassword;
  String? get errorMessage => _errorMessage;

  void togglePasswordVisibility() {
    _obscurePassword = !_obscurePassword;
    notifyListeners();
  }

  String? validateEmail(String? value) {
    if (value == null || value.trim().isEmpty) {
      return AppStrings.emailRequired;
    }
    final trimmed = value.trim();
    if (trimmed.contains('@')) {
      final emailRegex = RegExp(r'^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$');
      if (!emailRegex.hasMatch(trimmed)) {
        return AppStrings.invalidEmail;
      }
    } else {
      if (trimmed.length < 3) {
        return 'Please enter a valid username or email';
      }
    }
    return null;
  }

  String? validatePassword(String? value) {
    if (value == null || value.isEmpty) {
      return AppStrings.passwordRequired;
    }
    if (value.length < 6) {
      return AppStrings.passwordTooShort;
    }
    return null;
  }

  Future<bool> login(BuildContext context) async {
    if (!(formKey.currentState?.validate() ?? false)) {
      return false;
    }

    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final user = await _authService.login(
        emailController.text,
        passwordController.text,
      );

      _isLoading = false;
      notifyListeners();

      if (context.mounted) {
        Navigator.of(context).pushReplacementNamed(
          AppRoutes.dashboard,
          arguments: user,
        );
      }
      return true;
    } catch (e) {
      _isLoading = false;
      _errorMessage = e.toString().replaceFirst('Exception: ', '').replaceFirst('ApiException: ', '');
      notifyListeners();
      return false;
    }
  }

  @override
  void dispose() {
    emailController.dispose();
    passwordController.dispose();
    super.dispose();
  }
}

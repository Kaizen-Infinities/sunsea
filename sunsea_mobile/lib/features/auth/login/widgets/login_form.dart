import 'package:flutter/material.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/constants/app_strings.dart';
import '../../../../core/routes/app_routes.dart';
import '../../../../widgets/custom_text_field.dart';
import '../login_controller.dart';

/// Form widget containing username/email, password, and forgot password link.
class LoginForm extends StatelessWidget {
  final LoginController controller;

  const LoginForm({super.key, required this.controller});

  @override
  Widget build(BuildContext context) {
    return Form(
      key: controller.formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          CustomTextField(
            label: AppStrings.usernameOrEmailLabel,
            hint: AppStrings.usernameOrEmailHint,
            labelIcon: Icons.email_rounded,
            controller: controller.emailController,
            keyboardType: TextInputType.emailAddress,
            validator: controller.validateEmail,
          ),
          const SizedBox(height: 20),
          CustomTextField(
            label: AppStrings.passwordLabel,
            hint: AppStrings.passwordHint,
            labelIcon: Icons.lock_rounded,
            controller: controller.passwordController,
            obscureText: controller.obscurePassword,
            suffixIcon: IconButton(
              icon: Icon(
                controller.obscurePassword
                    ? Icons.visibility_off_outlined
                    : Icons.visibility_outlined,
                color: const Color(0xFF94A3B8),
                size: 20,
              ),
              onPressed: controller.togglePasswordVisibility,
            ),
            validator: controller.validatePassword,
          ),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerRight,
            child: GestureDetector(
              onTap: () {
                Navigator.of(context).pushNamed(AppRoutes.forgotPassword);
              },
              child: const Text(
                AppStrings.forgotPassword,
                style: TextStyle(
                  color: AppColors.forgotPasswordRed,
                  fontWeight: FontWeight.w600,
                  fontSize: 12,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

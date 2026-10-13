import 'package:flutter/material.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/constants/app_strings.dart';

/// Header section for the login form with title and subtitle matching the ERP UI.
class WelcomeSection extends StatelessWidget {
  const WelcomeSection({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        RichText(
          text: const TextSpan(
            style: TextStyle(
              fontSize: 26,
              fontWeight: FontWeight.w800,
              fontStyle: FontStyle.italic,
              letterSpacing: -0.5,
              height: 1.2,
            ),
            children: [
              TextSpan(
                text: 'Welcome ',
                style: TextStyle(color: AppColors.textPrimary),
              ),
              TextSpan(
                text: 'Back!',
                style: TextStyle(color: AppColors.royalBlue),
              ),
            ],
          ),
        ),
        const SizedBox(height: 6),
        const Text(
          AppStrings.loginSubtitle,
          style: TextStyle(
            fontSize: 13,
            color: AppColors.textSecondary,
            height: 1.4,
          ),
        ),
      ],
    );
  }
}

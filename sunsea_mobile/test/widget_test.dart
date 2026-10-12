import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/core/constants/app_strings.dart';
import 'package:sunsea_mobile/main.dart';

void main() {
  testWidgets('App smoke test - renders login screen',
      (WidgetTester tester) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(const SunseaApp());
    await tester.pumpAndSettle();

    // Verify that login elements are displayed.
    expect(find.text(AppStrings.loginSubtitle), findsOneWidget);
    expect(find.text(AppStrings.loginButton), findsOneWidget);
  });
}

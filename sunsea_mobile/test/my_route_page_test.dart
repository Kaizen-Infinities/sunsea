import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/features/routes/my_route_page.dart';

void main() {
  testWidgets('MyRoutePage does not show VIP or Delivered badges by default on customers',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const MaterialApp(
        home: MyRoutePage(),
      ),
    );
    await tester.pumpAndSettle();

    // Verify My Route page title renders
    expect(find.text('My Route'), findsOneWidget);

    // Verify VIP badge is NOT present on the route customer cards
    expect(find.text('VIP'), findsNothing);

    // Verify Delivered badge is NOT present by default on the route customer cards
    expect(find.text('Delivered'), findsNothing);

    // Verify customer cards render with Outstanding amount and Collect action
    expect(find.textContaining('Outstanding:'), findsWidgets);
    expect(find.text('Collect'), findsWidgets);
  });

  testWidgets(
      'Tapping customer opens action sheet and Collect Payment sheet without overflow',
      (WidgetTester tester) async {
    // Set a compact mobile screen size to strictly test for overflows
    tester.view.physicalSize = const Size(360 * 2, 640 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const MaterialApp(
        home: MyRoutePage(),
      ),
    );
    await tester.pumpAndSettle();

    // Tap first customer card
    final firstCustomerCard = find.text('Collect').first;
    await tester.tap(firstCustomerCard);
    await tester.pumpAndSettle();

    // Verify action sheet opened
    expect(find.text('Collect Payment'), findsOneWidget);
    expect(find.text('Record Follow-up / Not Paid'), findsOneWidget);

    // Tap 'Collect Payment' to open collection sheet
    await tester.tap(find.text('Collect Payment'));
    await tester.pumpAndSettle();

    // Verify Collect Payment bottom sheet opened without any overflow
    expect(find.text('Confirm & Save Collection'), findsOneWidget);
    expect(find.text('Collection Amount (₹) *'), findsOneWidget);
    expect(find.text('Payment Mode *'), findsOneWidget);

    // Close the sheet
    await tester.tap(find.byIcon(Icons.close));
    await tester.pumpAndSettle();
  });
}

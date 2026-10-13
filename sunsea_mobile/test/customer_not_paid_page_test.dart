import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/features/customers/customer_details_page.dart';
import 'package:sunsea_mobile/features/customers/customer_not_paid_page.dart';
import 'package:sunsea_mobile/features/customers/models/customer_model.dart';

void main() {
  final testCustomer = CustomerModel.sampleCustomers.first;

  testWidgets(
      'CustomerNotPaidPage renders all elements accurately matching reference image 6. Collection - Not Paid Flow',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      MaterialApp(
        home: CustomerNotPaidPage(customer: testCustomer),
      ),
    );
    await tester.pumpAndSettle();

    // 1. Header
    expect(find.text('Follow Up'), findsOneWidget);
    expect(find.byIcon(Icons.arrow_back_rounded), findsOneWidget);

    // 2. Alert Banner
    expect(find.text('Customer Not Paid'), findsOneWidget);
    expect(find.byIcon(Icons.close_rounded), findsOneWidget);

    // 3. Reason Field
    expect(find.text('Reason'), findsOneWidget);
    expect(find.text('Payment Delay'), findsOneWidget);

    // 4. Expected Payment Date Field
    expect(find.text('Expected Payment Date'), findsOneWidget);
    expect(find.text('10 Oct 2026'), findsOneWidget);
    expect(find.byIcon(Icons.calendar_today_outlined), findsOneWidget);

    // 5. Remarks Field & Counter
    expect(find.text('Remarks (Optional)'), findsOneWidget);
    expect(find.text('Customer promised to pay on 10th.'), findsOneWidget);
    expect(find.textContaining('Character count:'), findsOneWidget);

    // 6. Action Button
    expect(find.text('Submit Follow Up'), findsOneWidget);
  });

  testWidgets(
      'Entering remarks updates character counter and submitting displays confirmation dialog',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      MaterialApp(
        home: CustomerNotPaidPage(customer: testCustomer),
      ),
    );
    await tester.pumpAndSettle();

    // Enter new remarks
    final textField = find.byType(TextField);
    await tester.enterText(textField, 'Will pay tomorrow');
    await tester.pumpAndSettle();

    expect(find.text('Character count: 17/200'), findsOneWidget);

    // Submit follow-up
    await tester.tap(find.text('Submit Follow Up'));
    await tester.pumpAndSettle();

    // Dialog should show
    expect(find.text('Follow-up Recorded'), findsOneWidget);
    expect(find.text('Reason: Payment Delay'), findsOneWidget);

    // Tap OK
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
  });

  testWidgets(
      'CustomerDetailsPage does not show Not Paid or Start Collection action bar',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      MaterialApp(
        home: CustomerDetailsPage(customer: testCustomer),
      ),
    );
    await tester.pumpAndSettle();

    // Verify both Not Paid and Start Collection are removed from details screen
    expect(find.text('Not Paid'), findsNothing);
    expect(find.text('Start Collection'), findsNothing);
  });
}

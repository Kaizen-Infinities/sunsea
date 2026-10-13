import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/features/dashboard/dashboard_page.dart';

void main() {
  testWidgets(
      'Dashboard renders single allocated district in location bar and all dashboard cards',
      (WidgetTester tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: DashboardPage(),
      ),
    );
    await tester.pumpAndSettle();

    // Verify Greeting and Profile
    expect(find.text('Hi, Arun Kumar'), findsOneWidget);
    expect(find.text('Sales Representative'), findsOneWidget);

    // Verify Single Allocated District in LocationBar
    expect(find.text('Madurai District'), findsOneWidget);
    expect(find.text('Allocated Route • Admin Assigned'), findsOneWidget);
    expect(find.text('Assigned'), findsOneWidget);

    // Verify 4 Metric Cards
    expect(find.text("Today's Collection"), findsOneWidget);
    expect(find.text('₹ 42,500'), findsOneWidget);
    expect(find.text('12% vs yesterday'), findsOneWidget);

    expect(find.text("Today's Customers"), findsOneWidget);
    expect(find.text('10'), findsOneWidget);
    expect(find.text('4 / 10 collected'), findsOneWidget);

    expect(find.text('Pending Payments'), findsOneWidget);
    expect(find.text('6'), findsOneWidget);
    expect(find.text('₹ 85,000'), findsOneWidget);

    expect(find.text("Today's Reminders"), findsOneWidget);
    expect(find.text('3 Due Today'), findsOneWidget);
    expect(find.text('2 Overdue'), findsOneWidget);

    // Verify Collection Summary Card (no logged-in user in this test, so no
    // daily data has been fetched — the card shows its real empty state
    // rather than the old hardcoded Daily/Weekly/Monthly mock chart).
    expect(find.text('Collection Summary'), findsOneWidget);
    expect(find.text('No collections recorded for this date'), findsOneWidget);
    expect(find.text('Daily'), findsNothing);
    expect(find.text('Weekly'), findsNothing);
    expect(find.text('Monthly'), findsNothing);

    // Verify Bottom Navigation Bar
    expect(find.text('Home'), findsOneWidget);
    expect(find.text('Customers'), findsOneWidget);
    expect(find.text('Collections'), findsOneWidget);
    expect(find.text('Reminders'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
  });

  testWidgets(
      'Dashboard Today Customers metric card navigates to CustomersPage showing allocated district customers',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(360 * 2, 740 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const MaterialApp(
        home: DashboardPage(allocatedDistrict: 'Madurai'),
      ),
    );
    await tester.pumpAndSettle();

    // Tap on Today's Customers metric card
    await tester.tap(find.text("Today's Customers"));
    await tester.pumpAndSettle();

    // Verify it navigates to Assigned Customers screen with Madurai customers
    expect(find.text("Assigned Customers"), findsOneWidget);
    expect(find.text('Madurai District (Allocated)'), findsOneWidget);
    expect(find.text('Sri Lakshmi Traders'), findsOneWidget);
    expect(find.text('ABC Plastics'), findsOneWidget);

    // Other district customers should NOT be present
    expect(find.text('V.R. Enterprises'), findsNothing);
  });
}

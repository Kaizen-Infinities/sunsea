import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/features/customers/customers_page.dart';
import 'package:sunsea_mobile/features/dashboard/dashboard_page.dart';

void main() {
  testWidgets(
      'CustomersPage renders allocated Madurai customers when sales rep is assigned to Madurai',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const MaterialApp(
        home: CustomersPage(assignedLocation: 'Madurai'),
      ),
    );
    await tester.pumpAndSettle();

    // Verify Title & Allocated District subtitle
    expect(find.text("Assigned Customers"), findsOneWidget);
    expect(find.text('Madurai District (Allocated)'), findsOneWidget);

    // Verify Search hint
    expect(find.text('Search customer...'), findsOneWidget);

    // Verify Filter Tabs (Now only All is shown as requested)
    expect(find.text('All (10)'), findsOneWidget);
    expect(find.text('Today (10)'), findsNothing);
    expect(find.text('Pending (4)'), findsNothing);

    // Verify Madurai customers are shown
    expect(find.text('Sri Lakshmi Traders'), findsOneWidget);
    expect(find.text('Madurai'), findsWidgets);
    expect(find.text('₹18,500'), findsOneWidget);
    expect(find.text('Paid Today'), findsWidgets);

    expect(find.text('ABC Plastics'), findsOneWidget);
    expect(find.text('₹12,200'), findsOneWidget);
    // "Pending" status badge removed from UI as requested
    expect(find.text('Pending'), findsNothing);

    expect(find.text('S.P. Traders'), findsOneWidget);
    expect(find.text('₹16,300'), findsOneWidget);
    expect(find.text('Follow Up'), findsWidgets);

    expect(find.text('Murugan Polythene Stores'), findsOneWidget);
    expect(find.text('₹24,800'), findsOneWidget);

    // Non-Madurai customers (e.g., Theni / Dindigul) should NOT appear
    expect(find.text('V.R. Enterprises'), findsNothing);
    expect(find.text('M.K. Agencies'), findsNothing);
  });

  testWidgets(
      'Searching and filtering Madurai customers dynamically within assigned location',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const MaterialApp(
        home: CustomersPage(assignedLocation: 'Madurai'),
      ),
    );
    await tester.pumpAndSettle();

    // Search for ABC
    await tester.enterText(find.byType(TextField), 'ABC');
    await tester.pumpAndSettle();

    expect(find.text('ABC Plastics'), findsOneWidget);
    expect(find.text('Sri Lakshmi Traders'), findsNothing);

    // Clear search
    await tester.enterText(find.byType(TextField), '');
    await tester.pumpAndSettle();
    expect(find.text('Sri Lakshmi Traders'), findsOneWidget);

    // Tap on Sri Lakshmi Traders to navigate to Customer Details screen
    await tester.tap(find.text('Sri Lakshmi Traders'));
    await tester.pumpAndSettle();
    expect(find.text('Customer Details'), findsOneWidget);
    expect(find.text('Start Collection'), findsNothing);
    expect(find.text('Not Paid'), findsNothing);
  });

  testWidgets(
      'CustomersPage renders Theni customers when sales rep is assigned to Theni',
      (WidgetTester tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: CustomersPage(assignedLocation: 'Theni'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('V.R. Enterprises'), findsOneWidget);
    expect(find.text('Theni District (Allocated)'), findsOneWidget);
    expect(find.text('Sri Lakshmi Traders'), findsNothing);
  });

  testWidgets('Dashboard bottom nav transitions to Customers page and back',
      (WidgetTester tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: DashboardPage(),
      ),
    );
    await tester.pumpAndSettle();

    // Tap Customers in bottom navigation
    await tester.tap(find.text('Customers'));
    await tester.pumpAndSettle();

    // Should now show Assigned Customers screen with Madurai customers
    expect(find.text("Assigned Customers"), findsOneWidget);
    expect(find.text('Sri Lakshmi Traders'), findsOneWidget);

    // Tap Back Arrow in Customers screen
    await tester.tap(find.byIcon(Icons.arrow_back_rounded));
    await tester.pumpAndSettle();

    // Should be back on Home Dashboard
    expect(find.text('Hi, Arun Kumar'), findsOneWidget);
  });
}

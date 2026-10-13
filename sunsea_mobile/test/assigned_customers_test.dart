import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/features/customers/customers_page.dart';
import 'package:sunsea_mobile/features/customers/models/customer_model.dart';
import 'package:sunsea_mobile/features/dashboard/dashboard_page.dart';
import 'package:sunsea_mobile/models/user_model.dart';
import 'package:sunsea_mobile/services/auth_service.dart';
import 'package:sunsea_mobile/services/customer_service.dart';

void main() {
  test('CustomerService returns empty list on API failure and never returns mock customers', () async {
    final service = CustomerService();
    final customers = await service.fetchAssignedCustomers();

    // Verify API failure returns empty list without exposing mock customers as real data
    expect(customers, isEmpty);
  });

  testWidgets('CustomersPage displays Sanjay assigned route customers for Dindigul and Salem',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    const sanjayUser = UserModel(
      id: '0871f24e-bd61-482f-b98d-d84dc6a723c8',
      name: 'Sanjay',
      email: 'sanjay@sunsea.in',
      username: 'sanjay',
      role: 'Sales Manager',
      employeeId: '1002',
    );

    await tester.pumpWidget(
      MaterialApp(
        home: CustomersPage(
          user: sanjayUser,
          assignedLocation: 'Dindigul',
          customCustomers: CustomerModel.sanjayAssignedCustomers,
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Verify Dindigul customers are rendered
    expect(find.text('Radha plastics'), findsOneWidget);
    expect(find.text('Vishnu plastics'), findsOneWidget);
    expect(find.text('Dindigul 2'), findsOneWidget);
    expect(find.text('₹25,031.80'), findsOneWidget);
    expect(find.text('₹10,725.60'), findsOneWidget);

    // Salem customer should NOT be visible while Dindigul is selected
    expect(find.text('Dindigul 1'), findsNothing);

    // Tap "All Districts (4)" pill to view all assigned shops across Dindigul & Salem
    expect(find.text('All Districts (4)'), findsOneWidget);
    await tester.tap(find.text('All Districts (4)'));
    await tester.pumpAndSettle();

    // Now all 4 customers should be visible
    expect(find.text('Radha plastics'), findsOneWidget);
    expect(find.text('Vishnu plastics'), findsOneWidget);
    expect(find.text('Dindigul 1'), findsOneWidget); // Salem shop!
    expect(find.text('Dindigul 2'), findsOneWidget);

    // Tap "Salem (1)" pill to filter only Salem customers
    expect(find.text('Salem (1)'), findsOneWidget);
    await tester.ensureVisible(find.text('Salem (1)'));
    await tester.tap(find.text('Salem (1)'));
    await tester.pumpAndSettle();

    expect(find.text('Dindigul 1'), findsOneWidget);
    expect(find.text('Radha plastics'), findsNothing);
  });

  testWidgets('Customer filter sheet allows filtering by Area and resetting',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      MaterialApp(
        home: CustomersPage(
          assignedLocation: 'Dindigul',
          allocatedLocations: const ['Dindigul', 'Salem'],
          customCustomers: CustomerModel.sanjayAssignedCustomers,
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Tap the filter funnel icon
    await tester.tap(find.byIcon(Icons.filter_alt_outlined));
    await tester.pumpAndSettle();

    // Verify filter sheet appears with "Filter by Area"
    expect(find.text('Filter by Area'), findsOneWidget);
    expect(find.text('All Areas'), findsOneWidget);

    // Tap "Apply Filter" to close
    await tester.tap(find.text('Apply Filter'));
    await tester.pumpAndSettle();

    expect(find.text('Radha plastics'), findsOneWidget);
  });

  testWidgets('Dashboard Assigned Route Customers card navigates with All Districts',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    const sanjayUser = UserModel(
      id: '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
      name: 'sanjay',
      email: 'sanjay@sunsea.in',
      username: 'sanjay',
      role: 'Sales Manager',
      employeeId: '1002',
    );
    AuthService.currentLoggedInUser = sanjayUser;

    await tester.pumpWidget(
      MaterialApp(
        home: DashboardPage(
          allocatedDistrict: 'Dindigul',
          allocatedLocations: const ['Dindigul', 'Salem'],
          initialAssignedCustomers: CustomerModel.sanjayAssignedCustomers,
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Verify "Assigned Route Customers" card is present with active shops count
    expect(find.text('Assigned Route Customers'), findsOneWidget);
    expect(find.text('4 Active Shops'), findsOneWidget);

    // Tap the Assigned Route Customers card
    await tester.tap(find.text('Assigned Route Customers'));
    await tester.pumpAndSettle();

    // Should navigate to CustomersPage and show all 4 shops
    expect(find.text('Assigned Customers'), findsOneWidget);
    expect(find.text('Radha plastics'), findsOneWidget);
    expect(find.text('Dindigul 1'), findsOneWidget);
  });
}

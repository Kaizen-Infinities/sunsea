import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/features/customers/models/customer_model.dart';
import 'package:sunsea_mobile/features/dashboard/dashboard_page.dart';
import 'package:sunsea_mobile/models/user_model.dart';
import 'package:sunsea_mobile/services/auth_service.dart';

void main() {
  testWidgets('Dashboard renders Real-time Sales Rep cards for Sanjay with In-Hand Cash',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    const sanjayUser = UserModel(
      id: '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
      name: 'sanjay',
      email: 'sanjay@sunsea.in',
      username: 'sanjay',
      role: 'Sales Representative',
      employeeId: '1002',
    );

    // Set logged-in user
    AuthService.currentLoggedInUser = sanjayUser;

    await tester.pumpWidget(
      MaterialApp(
        home: DashboardPage(
          allocatedDistrict: 'Dindigul',
          initialAssignedCustomers: CustomerModel.sanjayAssignedCustomers,
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Verify Sanjay Rep Code in header
    expect(find.text('SR-001 • ID: 1002'), findsNothing);
    expect(find.textContaining('SR-001'), findsOneWidget);

    // Verify Card 1: Live In-Hand Cash
    expect(find.text('Live In-Hand Cash'), findsOneWidget);
    expect(find.text('₹1,000.00'), findsWidgets);
    expect(find.text('Available in-hand'), findsOneWidget);

    // Verify Card 2: Today's Collection (with 2 Visits)
    expect(find.text("Today's Collection"), findsOneWidget);
    expect(find.text('2 Visits'), findsOneWidget);

    // Verify Card 3: Pending Follow-ups Due (1 Reminder)
    expect(find.text('Pending Follow-ups Due'), findsOneWidget);
    expect(find.text('1 Reminder'), findsOneWidget);
    expect(find.text('Oct 10, 2026'), findsOneWidget);

    // Verify Card 4: Assigned Route Customers (4 Active Shops)
    expect(find.text('Assigned Route Customers'), findsOneWidget);
    expect(find.text('4 Active Shops'), findsOneWidget);
    expect(find.text('Dindigul & Salem'), findsOneWidget);

    // Clean up
    AuthService.currentLoggedInUser = null;
  });
}

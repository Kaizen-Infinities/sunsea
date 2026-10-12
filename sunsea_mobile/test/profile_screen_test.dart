import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/models/user_model.dart';
import 'package:sunsea_mobile/screens/profile_screen.dart';

void main() {
  testWidgets('ProfileScreen renders all profile sections and user details accurately', (WidgetTester tester) async {
    const testUser = UserModel(
      id: '0871f24e-bd61-482f-b98d-d84dc6a723c8',
      name: 'Sanjay',
      email: 'sanjay@sunsea.in',
      username: 'sanjay',
      role: 'Sales Manager',
      employeeId: '1002',
      status: 'active',
    );

    await tester.pumpWidget(
      const MaterialApp(
        home: ProfileScreen(user: testUser),
      ),
    );
    await tester.pumpAndSettle();

    // Verify App Bar
    expect(find.text('My Profile'), findsOneWidget);

    // Verify Header Summary
    expect(find.text('Sanjay'), findsOneWidget);
    expect(find.text('#1002'), findsOneWidget);
    expect(find.text('ACTIVE'), findsWidgets);

    // 1. Job Information
    expect(find.text('Job Information'), findsOneWidget);
    expect(find.text('Department'), findsOneWidget);
    expect(find.text('Sales'), findsOneWidget);
    expect(find.text('Designation'), findsOneWidget);
    expect(find.text('Sales Manager'), findsOneWidget);
    expect(find.text('Employee Type'), findsOneWidget);
    expect(find.text('PERMANENT'), findsOneWidget);
    expect(find.text('08-10-2026'), findsWidgets);

    // 2. Personal Information
    expect(find.text('Personal Information'), findsOneWidget);
    expect(find.text('08-10-2009'), findsOneWidget);
    expect(find.text('Blood Group'), findsOneWidget);
    expect(find.text('A+'), findsOneWidget);
    expect(find.text("Father's Name"), findsOneWidget);
    expect(find.text("Mother's Name"), findsOneWidget);

    // 3. Contact Information
    expect(find.text('Contact Information'), findsOneWidget);
    expect(find.text('Official Email'), findsOneWidget);
    expect(find.text('Official Mobile'), findsOneWidget);
    expect(find.text('sanjay@sunsea.in'), findsOneWidget);

    // 4. Emergency Contacts (Overflow-proof)
    expect(find.text('Emergency Contacts'), findsOneWidget);
    expect(find.text('PRIMARY CONTACT'), findsOneWidget);
    expect(find.text('SECONDARY CONTACT'), findsOneWidget);
    expect(find.text('em name'), findsOneWidget);
    expect(find.text('en name'), findsOneWidget);

    // 5. Addresses
    expect(find.text('Addresses'), findsOneWidget);

    // 6. Government IDs
    expect(find.text('Government IDs'), findsOneWidget);
    expect(find.text('Aadhaar'), findsOneWidget);
    expect(find.text('PAN'), findsOneWidget);

    // 7. Bank Details
    expect(find.text('Bank Details'), findsOneWidget);

    // 8. ERP Account
    expect(find.text('ERP Account'), findsOneWidget);
    expect(find.text('@sanjay'), findsOneWidget);
  });
}

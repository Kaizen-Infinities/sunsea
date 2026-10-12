import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/features/customers/customer_details_page.dart';
import 'package:sunsea_mobile/features/customers/models/customer_model.dart';

void main() {
  testWidgets('CustomerDetailsPage renders all elements matching reference image',
      (WidgetTester tester) async {
    final customer = CustomerModel.sampleCustomers.first;

    await tester.pumpWidget(
      MaterialApp(
        home: CustomerDetailsPage(customer: customer),
      ),
    );
    await tester.pumpAndSettle();

    // Verify Title
    expect(find.text('Customer Details'), findsOneWidget);

    // Verify Customer Top Card Info
    expect(find.text('Sri Lakshmi Traders'), findsOneWidget);
    expect(find.text('SL'), findsOneWidget);
    expect(find.text('Active'), findsOneWidget);
    expect(find.text('+91 98765 43210'), findsWidgets);
    expect(find.text('Madurai, Tamil Nadu'), findsOneWidget);
    expect(find.text('GST: 33AAAC0.1234F1Z5'), findsOneWidget);

    // Verify Metric Cards
    expect(find.text('Outstanding Amount'), findsOneWidget);
    expect(find.textContaining('18,500'), findsOneWidget);
    expect(find.text('Last Collection'), findsOneWidget);
    expect(find.text('02 Oct 2026'), findsOneWidget);
    expect(find.text('₹5,000'), findsOneWidget);

    // Verify Tab Bar (Notes tab removed as requested)
    expect(find.text('Details'), findsOneWidget);
    expect(find.text('History'), findsOneWidget);
    expect(find.text('Notes'), findsNothing);

    // Verify Customer Information Section (under Details tab)
    expect(find.text('Customer Information'), findsOneWidget);
    expect(find.text('Contact Person'), findsOneWidget);
    expect(find.text('Ramesh'), findsOneWidget);
    expect(find.text('Address'), findsOneWidget);
    expect(find.text('No. 12, West Street, Madurai'), findsOneWidget);
    expect(find.text('Area'), findsOneWidget);
    expect(find.text('Madurai'), findsOneWidget);

    // Verify Not Paid and Start Collection are removed from Assigned Customers details
    expect(find.text('Start Collection'), findsNothing);
    expect(find.text('Not Paid'), findsNothing);
  });

  testWidgets('Switching tabs works seamlessly',
      (WidgetTester tester) async {
    final customer = CustomerModel.sampleCustomers.first;

    await tester.pumpWidget(
      MaterialApp(
        home: CustomerDetailsPage(customer: customer),
      ),
    );
    await tester.pumpAndSettle();

    // Verify Notes tab is not present
    expect(find.text('Notes'), findsNothing);

    // Switch to History Tab
    await tester.tap(find.text('History'));
    await tester.pumpAndSettle();
    expect(find.text('Collection History'), findsOneWidget);
    expect(find.text('UPI (GPay) • REC-2026-8812'), findsOneWidget);

    // Switch back to Details Tab
    await tester.tap(find.text('Details'));
    await tester.pumpAndSettle();
    expect(find.text('Customer Information'), findsOneWidget);
  });
}

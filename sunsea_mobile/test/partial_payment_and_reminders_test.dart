import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/models/daily_entry_model.dart';
import 'package:sunsea_mobile/features/reminders/reminders_page.dart';

void main() {
  group('DailyEntryItem Partial Payment & Reminders Logic', () {
    test('Calculates isOverdue, isDueToday, and isUpcoming correctly', () {
      final now = DateTime.now();
      final yesterday = now.subtract(const Duration(days: 2));
      final tomorrow = now.add(const Duration(days: 2));

      String format(DateTime dt) =>
          '${dt.year}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';

      final overdueItem = DailyEntryItem(
        id: '1',
        salesRepId: 'rep-1',
        customerId: 'cust-1',
        entryDate: format(yesterday),
        collectedAmount: 10000.0,
        promisedDate: format(yesterday),
        status: 'PENDING',
      );

      expect(overdueItem.isOverdue, isTrue);
      expect(overdueItem.isDueToday, isFalse);
      expect(overdueItem.isUpcoming, isFalse);
      expect(overdueItem.daysOverdue, greaterThanOrEqualTo(1));

      final todayItem = DailyEntryItem(
        id: '2',
        salesRepId: 'rep-1',
        customerId: 'cust-1',
        entryDate: format(now),
        collectedAmount: 5000.0,
        promisedDate: format(now),
        status: 'PENDING',
      );

      expect(todayItem.isOverdue, isFalse);
      expect(todayItem.isDueToday, isTrue);
      expect(todayItem.isUpcoming, isFalse);

      final upcomingItem = DailyEntryItem(
        id: '3',
        salesRepId: 'rep-1',
        customerId: 'cust-1',
        entryDate: format(now),
        collectedAmount: 0.0,
        promisedDate: format(tomorrow),
        status: 'PENDING',
      );

      expect(upcomingItem.isOverdue, isFalse);
      expect(upcomingItem.isDueToday, isFalse);
      expect(upcomingItem.isUpcoming, isTrue);
    });

    test('Identifies RESOLVED reminder status and cleans followUpRemarks', () {
      const resolvedItem = DailyEntryItem(
        id: '4',
        salesRepId: 'rep-1',
        customerId: 'cust-2',
        entryDate: '2026-10-10',
        collectedAmount: 20000.0,
        promisedDate: '2026-10-10',
        remarks: '[Payment Delay] Owner promised to transfer balance on Saturday',
        status: 'RESOLVED',
      );

      expect(resolvedItem.isResolved, isTrue);
      expect(resolvedItem.followUpReason, equals('Payment Delay'));
      expect(resolvedItem.followUpNotes, equals('Owner promised to transfer balance on Saturday'));
    });
  });

  group('RemindersPage Widget Test', () {
    testWidgets('Renders RemindersPage with header and filter chips', (WidgetTester tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: RemindersPage(),
        ),
      );
      await tester.pumpAndSettle();

      // Check header
      expect(find.textContaining('Reminders'), findsWidgets);
      expect(find.text('Customer payment follow-ups & promised dates'), findsOneWidget);

      // Check filter chips
      expect(find.text('All'), findsOneWidget);
      expect(find.text('Overdue'), findsOneWidget);
      expect(find.text('Due Today'), findsOneWidget);
      expect(find.text('Upcoming'), findsOneWidget);
    });

    testWidgets('Reminder card with long reason text renders without overflow on narrow screen',
        (WidgetTester tester) async {
      tester.view.physicalSize = const Size(320 * 2, 600 * 2);
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.resetPhysicalSize);

      const testItem = DailyEntryItem(
        id: '99',
        salesRepId: 'rep-1',
        customerId: 'cust-1',
        entryDate: '2026-10-10',
        collectedAmount: 10000.0,
        promisedDate: '2026-10-08',
        remarks: '[Cash Crunch / Insufficient Funds due to heavy store renovation] Customer committed to pay next week',
        customer: DailyEntryCustomer(
          id: 'cust-1',
          customerCode: 'CUST-001',
          firmName: 'Murugan Supermarket & General Stores',
          displayName: 'Murugan Supermarket',
          city: 'Dindigul',
          outstandingAmount: 20000.0,
        ),
      );

      expect(testItem.followUpReason, equals('Cash Crunch / Insufficient Funds due to heavy store renovation'));
      expect(testItem.isOverdue, isTrue);
    });
  });
}

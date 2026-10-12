import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/features/collections/collection_summary_page.dart';

void main() {
  // In this test environment there's no reachable backend, so
  // DailyRouteService.fetchDailyEntries falls back to
  // DailyEntriesData.sampleSanjayEntries (2 entries: Dindigul 1 collected
  // ₹1,000, Dindigul 2 collected ₹0 with a pending follow-up).
  testWidgets(
      'CollectionSummaryPage renders real per-date data (no Daily/Weekly/Monthly tabs, no fake trend)',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const MaterialApp(
        home: CollectionSummaryPage(),
      ),
    );
    await tester.pumpAndSettle();

    // 1. Header
    expect(find.text('Collection Summary'), findsOneWidget);
    expect(find.byIcon(Icons.arrow_back_rounded), findsOneWidget);

    // 2. The Daily/Weekly/Monthly segmented pills no longer exist —
    // the backend only ever serves one date at a time, so there's only one view.
    expect(find.text('Daily'), findsNothing);
    expect(find.text('Weekly'), findsNothing);
    expect(find.text('Monthly'), findsNothing);

    // 3. Date Selector Row still works (real per-date API)
    expect(find.byIcon(Icons.calendar_today_rounded), findsOneWidget);
    expect(find.byIcon(Icons.chevron_right_rounded), findsOneWidget);

    // 4. Total Collection Card — real numbers from the fallback sample data.
    // Total collected and Cash&UPI are both ₹1,000 here (the sample data's
    // only payment was cash), so the same formatted string appears twice.
    expect(find.text('Total Collection'), findsOneWidget);
    expect(find.text('₹1,000'), findsNWidgets(2));
    // The old hardcoded "10% vs yesterday" trend has been removed —
    // there's no real previous-period baseline to compare against.
    expect(find.textContaining('vs yesterday'), findsNothing);

    // Breakdown: Cash and Online, from the real summary fields
    expect(find.text('Cash'), findsOneWidget);
    expect(find.text('Online'), findsOneWidget);
    expect(find.byIcon(Icons.account_balance_wallet_rounded), findsOneWidget);
    expect(find.byIcon(Icons.credit_card_rounded), findsOneWidget);

    // 5. Customer Progress Section — real counts (1 of 2 entries collected)
    expect(find.text('Customer Progress'), findsOneWidget);
    expect(find.text('1 / 2 customers collected'), findsOneWidget);
    expect(find.text('50%'), findsOneWidget);

    // 6. Chart Card — real per-customer bars instead of fake hourly slots
    expect(find.text('Collections by Customer'), findsOneWidget);
    expect(find.text('Dindigul 1'), findsOneWidget);
    expect(find.text('Dindigul 2'), findsOneWidget);
    expect(find.text('9am'), findsNothing);
    expect(find.text('11am'), findsNothing);
  });

  testWidgets('Tapping a customer bar reveals a tooltip with the real collected amount',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(400 * 2, 850 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const MaterialApp(
        home: CollectionSummaryPage(),
      ),
    );
    await tester.pumpAndSettle();

    // Tap the "Dindigul 1" bar's x-axis label (collected ₹1,000 in the
    // fallback sample data) and confirm the tooltip shows the real amount.
    await tester.tap(find.text('Dindigul 1'));
    await tester.pumpAndSettle();

    expect(find.textContaining('Dindigul 1: ₹1,000'), findsOneWidget);
  });
}

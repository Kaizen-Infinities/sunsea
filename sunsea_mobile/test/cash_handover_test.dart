import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/core/constants/api_constants.dart';
import 'package:sunsea_mobile/features/dashboard/widgets/cash_handover_sheet.dart';
import 'package:sunsea_mobile/models/in_hand_balance_model.dart';

void main() {
  group('Cash Handover / Money Transfer & Expenses API & Model Tests', () {
    test('Scenario A: Full Money Transfer via UPI (₹1,000 Transfer) JSON Parsing', () {
      final scenarioAResponse = {
        "success": true,
        "message": "Successfully recorded Transfer: ₹1,000.00 to Sunsea Main Account. Closing In-Hand Balance: ₹0.00",
        "data": {
          "success": true,
          "voucher": {
            "id": 18,
            "voucherNo": "RST-00001",
            "type": "PAYMENT",
            "date": "2026-10-10T00:00:00.000Z",
            "narration": "Cash Handover / Transfer of ₹1000.00 to Sunsea Main Account by sanjay (SR-001) via UPI [Ref: UPI42891028374] - Google Pay UTR 42891028374 to Sunsea Main Account",
            "refDocType": "SALES_REP_HANDOVER",
            "refDocId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
            "createdBy": "0871f24e-bd61-482f-b98d-d84dc6a723c8"
          },
          "balance": {
            "salesRep": {
              "id": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
              "repCode": "SR-001",
              "fullName": "sanjay",
              "empCode": "1002",
              "ledgerId": 25
            },
            "totalCollected": 1000,
            "totalHandedOver": 1000,
            "inHandBalance": 0,
            "recentHandovers": [
              {
                "id": 46,
                "voucherId": 18,
                "voucherNo": "RST-00001",
                "date": "2026-10-10",
                "amount": 1000,
                "narration": "Cash Handover / Transfer of ₹1000.00 to Sunsea Main Account by sanjay (SR-001) via UPI"
              }
            ]
          }
        }
      };

      final parsed = InHandBalanceModel.fromApiJson(scenarioAResponse);
      expect(parsed.repId, '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f');
      expect(parsed.repCode, 'SR-001');
      expect(parsed.fullName, 'sanjay');
      expect(parsed.totalCollected, 1000.0);
      expect(parsed.totalHandedOver, 1000.0);
      expect(parsed.inHandBalance, 0.0);
      expect(parsed.formattedInHand, '₹0.00');
      expect(parsed.recentHandovers.length, 1);
      expect(parsed.recentHandovers.first.voucherNo, 'RST-00001');
      expect(parsed.recentHandovers.first.amount, 1000.0);
    });

    test('Scenario B: Split Money Transfer + Field Route Expenses (₹700 Transfer + ₹300 Petrol)', () {
      final scenarioBResponse = {
        "success": true,
        "message": "Successfully recorded Transfer: ₹700.00 to Sunsea Main Account, Expense: ₹300.00. Closing In-Hand Balance: ₹0.00",
        "data": {
          "success": true,
          "vouchers": [
            {
              "id": 19,
              "voucherNo": "RST-00002",
              "type": "PAYMENT",
              "date": "2026-10-10T00:00:00.000Z",
              "narration": "Cash Handover / Transfer of ₹700.00 to Sunsea Main Account by sanjay (SR-001) via UPI",
              "refDocType": "SALES_REP_HANDOVER",
              "refDocId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f"
            },
            {
              "id": 20,
              "voucherNo": "RSE-00001",
              "type": "PAYMENT",
              "date": "2026-10-10T00:00:00.000Z",
              "narration": "Route / Field Expense of ₹300.00 spent by sanjay (SR-001) [Bike Petrol & Toll ₹300]",
              "refDocType": "SALES_REP_EXPENSE",
              "refDocId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f"
            }
          ],
          "balance": {
            "salesRep": {
              "id": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
              "repCode": "SR-001",
              "fullName": "sanjay",
              "empCode": "1002",
              "ledgerId": 25
            },
            "totalCollected": 1000,
            "totalHandedOver": 1000,
            "inHandBalance": 0,
            "recentHandovers": [
              {
                "id": 48,
                "voucherId": 19,
                "voucherNo": "RST-00002",
                "date": "2026-10-10",
                "amount": 700,
                "narration": "Cash Handover / Transfer of ₹700.00 to Sunsea Main Account by sanjay (SR-001) via UPI"
              }
            ]
          }
        }
      };

      final parsed = InHandBalanceModel.fromApiJson(scenarioBResponse);
      expect(parsed.totalHandedOver, 1000.0);
      expect(parsed.inHandBalance, 0.0);
      expect(parsed.recentHandovers.first.voucherNo, 'RST-00002');
      expect(parsed.recentHandovers.first.amount, 700.0);
    });

    test('Endpoint resolution: /sales-reps/:repId/handovers matches backend route', () {
      const repId = '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f';
      expect(ApiConstants.salesRepHandovers(repId), '/sales-reps/40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f/handovers');
    });
  });

  group('CashHandoverSheet UI Widget Tests', () {
    testWidgets('Renders CashHandoverSheet with Available In-Hand Cash, Inputs, and Presets', (tester) async {
      const balance = InHandBalanceModel(
        repId: '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
        repCode: 'SR-001',
        fullName: 'sanjay',
        empCode: '1002',
        ledgerId: 25,
        totalCollected: 1000.0,
        totalHandedOver: 0.0,
        inHandBalance: 1000.0,
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => CashHandoverSheet.show(context, inHandBalance: balance),
                child: const Text('Open Handover'),
              ),
            ),
          ),
        ),
      );

      // Open sheet
      await tester.tap(find.text('Open Handover'));
      await tester.pumpAndSettle();

      // Verify Header & In-Hand display
      expect(find.text('Transfer Cash & Expenses'), findsOneWidget);
      expect(find.textContaining('SANJAY (SR-001)'), findsOneWidget);
      expect(find.text('₹1,000.00'), findsWidgets);

      // Verify Presets
      expect(find.text('Full Transfer (100%)'), findsOneWidget);
      expect(find.text('Split + Expense'), findsOneWidget);

      // Verify Form Fields
      expect(find.text('Transfer Amount (₹) *'), findsOneWidget);
      expect(find.textContaining('Route Expense Amount'), findsOneWidget);
      expect(find.text('Transferred To *'), findsOneWidget);
      expect(find.text('Payment Mode *'), findsOneWidget);

      // Tap Split + Expense Preset
      await tester.tap(find.text('Split + Expense'));
      await tester.pumpAndSettle();

      // Check that expense remarks field appears
      expect(find.text('Expense Remarks / Details *'), findsOneWidget);
      expect(find.text('Route Expenses:'), findsOneWidget);

      // Verify Action Button
      expect(find.text('Record Handover & Transfer'), findsOneWidget);
    });

    testWidgets('Client validation shows error when deduction exceeds in-hand balance', (tester) async {
      const balance = InHandBalanceModel(
        repId: '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f',
        repCode: 'SR-001',
        fullName: 'sanjay',
        empCode: '1002',
        ledgerId: 25,
        totalCollected: 1000.0,
        totalHandedOver: 0.0,
        inHandBalance: 1000.0,
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => CashHandoverSheet.show(context, inHandBalance: balance),
                child: const Text('Open Handover'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Handover'));
      await tester.pumpAndSettle();

      // Enter 1500 transfer amount
      final transferField = find.widgetWithText(TextField, '1000');
      await tester.enterText(transferField, '1500');
      await tester.pumpAndSettle();

      // Button should be disabled or error indicated
      final button = tester.widget<ElevatedButton>(find.byType(ElevatedButton).last);
      expect(button.onPressed, isNull);
    });
  });
}

import 'package:flutter_test/flutter_test.dart';
import 'package:sunsea_mobile/core/network/api_client.dart';
import 'package:sunsea_mobile/models/daily_entry_model.dart';
import 'package:sunsea_mobile/models/route_stop_model.dart';
import 'package:sunsea_mobile/models/user_model.dart';
import 'package:sunsea_mobile/services/daily_route_service.dart';

class MockApiClient extends ApiClient {
  String? lastEndpoint;
  Map<String, dynamic>? lastBody;
  dynamic returnData;

  MockApiClient({this.returnData});

  @override
  Future<dynamic> post(
    String endpoint, {
    Map<String, String>? headers,
    Map<String, dynamic>? body,
  }) async {
    lastEndpoint = endpoint;
    lastBody = body;
    return returnData ?? {'success': true, 'data': {}};
  }

  @override
  Future<dynamic> get(String endpoint, {Map<String, String>? headers}) async {
    lastEndpoint = endpoint;
    return returnData ?? {'success': true, 'data': {}};
  }
}

void main() {
  group('DailyRouteService & DailyEntryModel Tests', () {
    final sampleResponse = {
      "success": true,
      "message": "Daily entries fetched successfully",
      "data": {
        "salesRep": {
          "id": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
          "repCode": "SR-001",
          "fullName": "sanjay",
          "empCode": "1002"
        },
        "date": "2026-10-08",
        "summary": {
          "totalCollected": 1000,
          "cashAndUpiAmount": 1000,
          "chequeAmount": 0,
          "bankTransferAmount": 0,
          "repInHandAmount": 1000,
          "totalVisits": 2,
          "totalReminders": 1
        },
        "entries": [
          {
            "id": "38103334-a243-4107-b95e-a01779dc759c",
            "salesRepId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
            "customerId": "02aa70fd-f403-4d14-a646-041b095f4963",
            "entryDate": "2026-10-08",
            "collectedAmount": 1000,
            "paymentMode": "CASH",
            "referenceNo": "",
            "promisedDate": null,
            "remarks": "",
            "status": "COMPLETED",
            "customer": {
              "id": "02aa70fd-f403-4d14-a646-041b095f4963",
              "customerCode": "CUST003",
              "firmName": "Dindigul 1",
              "displayName": "Dindigul 1",
              "mobile": "",
              "email": "",
              "gstin": "",
              "city": "Salem",
              "state": "Tamil Nadu",
              "pincode": "",
              "addressLine": "",
              "outstandingAmount": 2650,
              "ledgerId": 23,
              "status": "Active",
              "customerType": "North",
              "customerGrade": "B Grade"
            }
          },
          {
            "id": "fc435f0e-13a9-4c64-b09d-b67bf449a775",
            "salesRepId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
            "customerId": "7ca67334-ad4a-49de-825a-f6e87322140b",
            "entryDate": "2026-10-08",
            "collectedAmount": 0,
            "paymentMode": "CASH",
            "referenceNo": "",
            "promisedDate": "2026-10-10",
            "remarks": "",
            "status": "COMPLETED",
            "customer": {
              "id": "7ca67334-ad4a-49de-825a-f6e87322140b",
              "customerCode": "CUST004",
              "firmName": "Dindigul 2",
              "displayName": "Dindigul 2",
              "mobile": "",
              "email": "",
              "gstin": "",
              "city": "Dindigul",
              "state": "Tamil Nadu",
              "pincode": "",
              "addressLine": "",
              "outstandingAmount": 1000,
              "ledgerId": 24,
              "status": "Active",
              "customerType": "North",
              "customerGrade": "B Grade"
            }
          }
        ]
      }
    };

    test('parses real 2026-10-08 daily entries JSON response correctly', () {
      final model = DailyEntriesData.fromJson(sampleResponse);

      expect(model.date, '2026-10-08');
      expect(model.salesRep?.repCode, 'SR-001');
      expect(model.salesRep?.fullName, 'sanjay');

      // Summary checks
      expect(model.summary.totalCollected, 1000.0);
      expect(model.summary.cashAndUpiAmount, 1000.0);
      expect(model.summary.repInHandAmount, 1000.0);
      expect(model.summary.totalVisits, 2);
      expect(model.summary.totalReminders, 1);

      // Entries checks
      expect(model.entries.length, 2);

      final entry1 = model.entries[0];
      expect(entry1.customer?.displayName, 'Dindigul 1');
      expect(entry1.collectedAmount, 1000.0);
      expect(entry1.paymentMode, 'CASH');
      expect(entry1.customer?.city, 'Salem');
      expect(entry1.customer?.outstandingAmount, 2650.0);

      final entry2 = model.entries[1];
      expect(entry2.customer?.displayName, 'Dindigul 2');
      expect(entry2.collectedAmount, 0.0);
      expect(entry2.promisedDate, '2026-10-10');
      expect(entry2.customer?.city, 'Dindigul');
      expect(entry2.customer?.outstandingAmount, 1000.0);
    });

    test('converts daily entry items to RouteStopModel accurately', () {
      final model = DailyEntriesData.fromJson(sampleResponse);
      final stops = model.entries.asMap().entries.map((e) {
        return e.value.toRouteStopModel(sequence: e.key + 1);
      }).toList();

      expect(stops.length, 2);
      expect(stops[0].customerName, 'Dindigul 1');
      expect(stops[0].city, 'Salem');
      expect(stops[0].status, StopStatus.delivered);
      expect(stops[0].outstanding, '₹2,650');

      expect(stops[1].customerName, 'Dindigul 2');
      expect(stops[1].city, 'Dindigul');
      expect(stops[1].outstanding, '₹1,000');
    });

    test('parses real 2026-10-09 zero daily entries response accurately', () {
      final sampleResponseToday = {
        "success": true,
        "message": "Daily entries fetched successfully",
        "data": {
          "salesRep": {
            "id": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
            "repCode": "SR-001",
            "fullName": "sanjay",
            "empCode": "1002"
          },
          "date": "2026-10-09",
          "summary": {
            "totalCollected": 0,
            "cashAndUpiAmount": 0,
            "chequeAmount": 0,
            "bankTransferAmount": 0,
            "repInHandAmount": 0,
            "totalVisits": 0,
            "totalReminders": 0
          },
          "entries": []
        }
      };

      final model = DailyEntriesData.fromJson(sampleResponseToday);

      expect(model.date, '2026-10-09');
      expect(model.salesRep?.id, '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f');
      expect(model.salesRep?.repCode, 'SR-001');
      expect(model.salesRep?.fullName, 'sanjay');
      expect(model.salesRep?.empCode, '1002');

      expect(model.summary.totalCollected, 0.0);
      expect(model.summary.formattedTotalCollected, '₹0');
      expect(model.summary.totalVisits, 0);
      expect(model.summary.totalReminders, 0);
      expect(model.entries, isEmpty);
    });

    test('parses live POST save daily entries (2 collections + 2 reminders) response accurately', () {
      final saveApiResponse = {
        "success": true,
        "message": "Daily entries saved successfully",
        "data": {
          "salesRep": {
            "id": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
            "repCode": "SR-001",
            "fullName": "sanjay",
            "empCode": "1002"
          },
          "date": "2026-10-09",
          "summary": {
            "totalCollected": 9150,
            "cashAndUpiAmount": 9150,
            "chequeAmount": 0,
            "bankTransferAmount": 0,
            "repInHandAmount": 9150,
            "totalVisits": 4,
            "totalReminders": 2
          },
          "entries": [
            {
              "id": "entry-id-1",
              "salesRepId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
              "customerId": "5845224c-5ecc-470b-852d-5698b9bb3919",
              "entryDate": "2026-10-09",
              "collectedAmount": 5000,
              "paymentMode": "CASH",
              "referenceNo": "RCP-0910-01",
              "promisedDate": null,
              "remarks": "Collected cash against outstanding bill - Radha Plastics rrr",
              "status": "COMPLETED",
              "customer": {
                "id": "5845224c-5ecc-470b-852d-5698b9bb3919",
                "customerCode": "CUST001",
                "firmName": "Radha Plastics rrr",
                "outstandingAmount": 20031.8
              }
            },
            {
              "id": "entry-id-2",
              "salesRepId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
              "customerId": "28f755fa-171a-453d-87ce-a8d0a06b63c0",
              "entryDate": "2026-10-09",
              "collectedAmount": 3500,
              "paymentMode": "CASH",
              "referenceNo": "RCP-0910-02",
              "promisedDate": null,
              "remarks": "Collected cash - Vishnu plastics",
              "status": "COMPLETED",
              "customer": {
                "id": "28f755fa-171a-453d-87ce-a8d0a06b63c0",
                "customerCode": "CUST002",
                "firmName": "Vishnu plastics",
                "outstandingAmount": 7225.6
              }
            },
            {
              "id": "entry-id-3",
              "salesRepId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
              "customerId": "02aa70fd-f403-4d14-a646-041b095f4963",
              "entryDate": "2026-10-09",
              "collectedAmount": 650,
              "paymentMode": "CASH",
              "referenceNo": "RCP-0910-03",
              "promisedDate": "2026-10-14",
              "remarks": "Partial cash paid ₹650. Promised remaining ₹2,000 on 14-Oct-2026 - Dindigul 1",
              "status": "COMPLETED",
              "customer": {
                "id": "02aa70fd-f403-4d14-a646-041b095f4963",
                "customerCode": "CUST003",
                "firmName": "Dindigul 1",
                "outstandingAmount": 2000
              }
            },
            {
              "id": "entry-id-4",
              "salesRepId": "40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f",
              "customerId": "7ca67334-ad4a-49de-825a-f6e87322140b",
              "entryDate": "2026-10-09",
              "collectedAmount": 0,
              "paymentMode": "CASH",
              "referenceNo": "",
              "promisedDate": "2026-10-16",
              "remarks": "Shop visit done. Owner requested 1 week time; promised full payment on 16-Oct-2026 - Dindigul 2",
              "status": "COMPLETED",
              "customer": {
                "id": "7ca67334-ad4a-49de-825a-f6e87322140b",
                "customerCode": "CUST004",
                "firmName": "Dindigul 2",
                "outstandingAmount": 1000
              }
            }
          ]
        }
      };

      final data = DailyEntriesData.fromJson(saveApiResponse);

      // Verify header & sales rep
      expect(data.date, '2026-10-09');
      expect(data.salesRep?.id, '40d29d5c-5ad2-49de-b5fe-0fe2fe46d46f');
      expect(data.salesRep?.fullName, 'sanjay');
      expect(data.salesRep?.repCode, 'SR-001');

      // Verify Summary metrics
      expect(data.summary.totalCollected, 9150.0);
      expect(data.summary.formattedTotalCollected, '₹9,150');
      expect(data.summary.cashAndUpiAmount, 9150.0);
      expect(data.summary.repInHandAmount, 9150.0);
      expect(data.summary.totalVisits, 4);
      expect(data.summary.totalReminders, 2);

      // Verify individual entries
      expect(data.entries.length, 4);
      expect(data.entries[0].customerId, '5845224c-5ecc-470b-852d-5698b9bb3919');
      expect(data.entries[0].collectedAmount, 5000.0);
      expect(data.entries[0].paymentMode, 'CASH');
      expect(data.entries[0].referenceNo, 'RCP-0910-01');

      expect(data.entries[1].customerId, '28f755fa-171a-453d-87ce-a8d0a06b63c0');
      expect(data.entries[1].collectedAmount, 3500.0);

      expect(data.entries[2].customerId, '02aa70fd-f403-4d14-a646-041b095f4963');
      expect(data.entries[2].collectedAmount, 650.0);
      expect(data.entries[2].promisedDate, '2026-10-14');

      expect(data.entries[3].customerId, '7ca67334-ad4a-49de-825a-f6e87322140b');
      expect(data.entries[3].collectedAmount, 0.0);
      expect(data.entries[3].promisedDate, '2026-10-16');
    });

    test('validates date format before submission', () async {
      final service = DailyRouteService(apiClient: MockApiClient());

      expect(
        () => service.saveDailyEntries(
          repId: 'rep-1',
          date: '09-10-2026', // Invalid format (should be YYYY-MM-DD)
          entries: [
            {'customerId': 'c1', 'collectedAmount': 100}
          ],
        ),
        throwsA(isA<ApiException>().having(
          (e) => e.message,
          'message',
          contains('Invalid date format'),
        )),
      );
    });

    test('validates non-empty entries list and customerId', () async {
      final service = DailyRouteService(apiClient: MockApiClient());

      expect(
        () => service.saveDailyEntries(
          repId: 'rep-1',
          date: '2026-10-09',
          entries: [],
        ),
        throwsA(isA<ApiException>().having(
          (e) => e.message,
          'message',
          contains('Please provide at least one route or collection entry'),
        )),
      );

      expect(
        () => service.saveDailyEntries(
          repId: 'rep-1',
          date: '2026-10-09',
          entries: [
            {'customerId': '', 'collectedAmount': 100}
          ],
        ),
        throwsA(isA<ApiException>().having(
          (e) => e.message,
          'message',
          contains('empty customerId'),
        )),
      );
    });

    test('normalizes UI payment modes to exact backend enums', () {
      expect(DailyRouteService.normalizePaymentMode('Cash'), 'CASH');
      expect(DailyRouteService.normalizePaymentMode('UPI (GPay / PhonePe)'), 'UPI');
      expect(DailyRouteService.normalizePaymentMode('gpay'), 'UPI');
      expect(DailyRouteService.normalizePaymentMode('Cheque'), 'CHEQUE');
      expect(DailyRouteService.normalizePaymentMode('Bank Transfer (NEFT/RTGS)'), 'BANK_TRANSFER');
      expect(DailyRouteService.normalizePaymentMode('FOLLOWUP_ONLY'), 'FOLLOWUP_ONLY');
      expect(DailyRouteService.normalizePaymentMode('Other delay'), 'FOLLOWUP_ONLY');
    });

    test('saveSingleCustomerEntry sends exact API field names and types', () async {
      final mock = MockApiClient(
        returnData: {
          'success': true,
          'data': {
            'salesRep': {'id': 'rep-xyz', 'repCode': 'SR-001', 'fullName': 'sanjay', 'empCode': '1002'},
            'date': '2026-10-09',
            'summary': {
              'totalCollected': 5000,
              'cashAndUpiAmount': 5000,
              'chequeAmount': 0,
              'bankTransferAmount': 0,
              'repInHandAmount': 5000,
              'totalVisits': 1,
              'totalReminders': 0
            },
            'entries': []
          }
        },
      );

      final service = DailyRouteService(apiClient: mock);
      const testUser = UserModel(
        id: 'usr-1',
        name: 'sanjay',
        email: 'sanjay@sunsea.in',
        salesRepId: 'rep-xyz',
      );

      final result = await service.saveSingleCustomerEntry(
        date: '2026-10-09',
        customerId: '5845224c-5ecc-470b-852d-5698b9bb3919',
        collectedAmount: 5000.0,
        paymentMode: 'Cash',
        referenceNo: 'RCP-0910-01',
        remarks: 'Collected cash against bill',
        status: 'COMPLETED',
        user: testUser,
      );

      // Verify endpoint called
      expect(mock.lastEndpoint, '/sales-reps/rep-xyz/daily-entries');

      // Verify request payload exact types
      final body = mock.lastBody!;
      expect(body['date'], '2026-10-09');
      expect(body['entries'], isA<List>());

      final entries = body['entries'] as List;
      expect(entries.length, 1);
      final entry = entries[0] as Map<String, dynamic>;
      expect(entry['customerId'], '5845224c-5ecc-470b-852d-5698b9bb3919');
      expect(entry['collectedAmount'], 5000.0);
      expect(entry['paymentMode'], 'CASH');
      expect(entry['referenceNo'], 'RCP-0910-01');
      expect(entry['promisedDate'], isNull);
      expect(entry['remarks'], 'Collected cash against bill');
      expect(entry['status'], 'COMPLETED');

      // Verify response parsed correctly
      expect(result.summary.totalCollected, 5000.0);
      expect(result.salesRep?.id, 'rep-xyz');
    });

    test('supports zero-amount follow-up visit with promisedDate', () async {
      final mock = MockApiClient(
        returnData: {
          'success': true,
          'data': {
            'salesRep': {'id': 'rep-xyz', 'repCode': 'SR-001', 'fullName': 'sanjay', 'empCode': '1002'},
            'date': '2026-10-09',
            'summary': {
              'totalCollected': 0,
              'cashAndUpiAmount': 0,
              'chequeAmount': 0,
              'bankTransferAmount': 0,
              'repInHandAmount': 0,
              'totalVisits': 1,
              'totalReminders': 1
            },
            'entries': []
          }
        },
      );

      final service = DailyRouteService(apiClient: mock);
      const testUser = UserModel(
        id: 'usr-1',
        name: 'sanjay',
        email: 'sanjay@sunsea.in',
        salesRepId: 'rep-xyz',
      );

      final result = await service.saveSingleCustomerEntry(
        date: '2026-10-09',
        customerId: '7ca67334-ad4a-49de-825a-f6e87322140b',
        collectedAmount: 0.0,
        paymentMode: 'FOLLOWUP_ONLY',
        promisedDate: '2026-10-16',
        remarks: 'Shop visit done. Owner requested 1 week time.',
        status: 'COMPLETED',
        user: testUser,
      );

      final entry = (mock.lastBody!['entries'] as List)[0] as Map<String, dynamic>;
      expect(entry['customerId'], '7ca67334-ad4a-49de-825a-f6e87322140b');
      expect(entry['collectedAmount'], 0.0);
      expect(entry['paymentMode'], 'FOLLOWUP_ONLY');
      expect(entry['promisedDate'], '2026-10-16');
      expect(entry['remarks'], contains('Shop visit done'));

      expect(result.summary.totalReminders, 1);
      expect(result.summary.totalCollected, 0.0);
    });
  });
}

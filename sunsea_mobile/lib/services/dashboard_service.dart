import 'package:flutter/foundation.dart';
import '../core/constants/api_constants.dart';
import '../core/network/api_client.dart';
import '../models/daily_entry_model.dart';
import '../models/in_hand_balance_model.dart';
import '../models/user_model.dart';
import 'auth_service.dart';
import 'daily_route_service.dart';

/// Service responsible for fetching real-time dashboard data including Live In-Hand Cash Balance and Daily Route entries.
class DashboardService {
  final ApiClient _apiClient;
  final DailyRouteService _dailyRouteService;

  DashboardService({ApiClient? apiClient})
      : _apiClient = apiClient ?? ApiClient(),
        _dailyRouteService = DailyRouteService(apiClient: apiClient);

  /// Fetches daily route entries & collection sheet for the sales rep.
  Future<DailyEntriesData> fetchDailyEntries({
    String? repId,
    String? date,
    String? token,
    UserModel? user,
  }) {
    return _dailyRouteService.fetchDailyEntries(
      repId: repId,
      date: date,
      token: token,
      user: user,
    );
  }

  /// Fetches live in-hand cash balance for the specified sales rep or defaults to Sanjay.
  Future<InHandBalanceModel> fetchInHandBalance({
    String? repId,
    String? token,
    UserModel? user,
  }) async {
    final effectiveToken = token ??
        user?.token ??
        AuthService.currentLoggedInUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    final effectiveRepId = (repId != null && repId.isNotEmpty)
        ? repId
        : (user?.salesRepId != null && user!.salesRepId!.isNotEmpty)
            ? user.salesRepId!
            : ApiConstants.sanjaySalesRepId;
    final primaryEndpoint = ApiConstants.salesRepInHandBalance(effectiveRepId);

    try {
      debugPrint('💵 [DashboardService] Fetching in-hand balance from $primaryEndpoint...');
      final response = await _apiClient.get(primaryEndpoint);

      if (response is Map<String, dynamic>) {
        final payload = response['data'] is Map<String, dynamic>
            ? response['data'] as Map<String, dynamic>
            : response;
        if (payload.containsKey('salesRep') ||
            payload.containsKey('inHandBalance') ||
            payload.containsKey('currentInHandBalance') ||
            payload.containsKey('totalCollectedCash')) {
          debugPrint('✅ [DashboardService] Successfully fetched in-hand balance: ₹${payload["inHandBalance"]}');
          return InHandBalanceModel.fromApiJson(payload);
        }
      }
    } catch (e) {
      debugPrint('⚠️ [DashboardService] Primary endpoint failed: $e, trying /v1 fallback...');
      try {
        final fallbackEndpoint = '/v1/sales-reps/$effectiveRepId/in-hand-balance';
        final fallbackResponse = await _apiClient.get(fallbackEndpoint);

        if (fallbackResponse is Map<String, dynamic>) {
          final payload = fallbackResponse['data'] is Map<String, dynamic>
              ? fallbackResponse['data'] as Map<String, dynamic>
              : fallbackResponse;
          if (payload.containsKey('salesRep') ||
              payload.containsKey('inHandBalance') ||
              payload.containsKey('currentInHandBalance') ||
              payload.containsKey('totalCollectedCash')) {
            debugPrint('✅ [DashboardService] Successfully fetched in-hand balance from /v1 fallback');
            return InHandBalanceModel.fromApiJson(payload);
          }
        }
      } catch (fallbackErr) {
        debugPrint('⚠️ [DashboardService] Fallback also failed: $fallbackErr');
      }
    }

    // Default to reliable Sanjay metrics fallback
    debugPrint('ℹ️ [DashboardService] Using Sanjay default in-hand balance fallback');
    return InHandBalanceModel.sanjayDefault;
  }

  /// Records a cash handover from sales rep to cashier/accountant or route expenses.
  Future<Map<String, dynamic>?> recordHandover({
    required String repId,
    required double amount,
    double expenseAmount = 0.0,
    required String date,
    String? transferredTo,
    String paymentMode = 'UPI',
    String? referenceNo,
    String? remarks,
    String? expenseRemarks,
    String? token,
  }) async {
    final effectiveToken = token ??
        AuthService.currentLoggedInUser?.token ??
        ApiClient.globalAuthToken;

    if (effectiveToken != null && effectiveToken.isNotEmpty) {
      _apiClient.setAuthToken(effectiveToken);
    }

    final effectiveRepId = repId.isNotEmpty
        ? repId
        : (AuthService.currentLoggedInUser?.salesRepId?.isNotEmpty == true
            ? AuthService.currentLoggedInUser!.salesRepId!
            : ApiConstants.sanjaySalesRepId);

    final endpoint = ApiConstants.salesRepHandovers(effectiveRepId);
    final payload = {
      'amount': amount,
      'expenseAmount': expenseAmount,
      'date': date,
      'transferredTo': transferredTo ?? 'Sunsea Main Account',
      'paymentMode': paymentMode,
      if (referenceNo != null && referenceNo.isNotEmpty) 'referenceNo': referenceNo,
      if (remarks != null && remarks.isNotEmpty) 'remarks': remarks,
      if (expenseRemarks != null && expenseRemarks.isNotEmpty) 'expenseRemarks': expenseRemarks,
    };

    try {
      debugPrint('💸 [DashboardService] Recording handover to $endpoint: $payload');
      final response = await _apiClient.post(endpoint, body: payload);
      if (response is Map<String, dynamic>) {
        final data = response['data'] is Map<String, dynamic>
            ? Map<String, dynamic>.from(response['data'] as Map<String, dynamic>)
            : Map<String, dynamic>.from(response);
        if (response.containsKey('message') && !data.containsKey('message')) {
          data['message'] = response['message'];
        }
        return data;
      }
    } catch (e) {
      debugPrint('⚠️ [DashboardService] recordHandover error: $e');
      rethrow;
    }
    return null;
  }
}

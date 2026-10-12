import 'package:flutter/material.dart';
import '../../features/auth/change_password/change_password_page.dart';
import '../../features/auth/forgot_password/forgot_password_page.dart';
import '../../features/auth/login/login_page.dart';
import '../../features/collections/collection_summary_page.dart';
import '../../features/customers/customer_details_page.dart';
import '../../features/customers/customer_not_paid_page.dart';
import '../../features/customers/customers_page.dart';
import '../../features/customers/models/customer_model.dart';
import '../../features/dashboard/dashboard_page.dart';
import '../../features/orders/my_orders_page.dart';
import '../../features/orders/quick_order_page.dart';
import '../../features/collections/daily_collection_sheet_page.dart';
import '../../features/routes/my_route_page.dart';
import '../../models/user_model.dart';
import '../../screens/profile_screen.dart';

/// Centralized application route definitions and route generator.
class AppRoutes {
  AppRoutes._();

  static const String login = '/login';
  static const String forgotPassword = '/forgot-password';
  static const String dashboard = '/dashboard';
  static const String customers = '/customers';
  static const String customerDetails = '/customer-details';
  static const String customerNotPaid = '/customer-not-paid';
  static const String collectionSummary = '/collection-summary';
  static const String profile = '/profile';
  static const String myRoute = '/my-route';
  static const String collectionSheet = '/collection-sheet';
  static const String quickOrder = '/quick-order';
  static const String myOrders = '/my-orders';
  static const String changePassword = '/change-password';

  static const String initialRoute = login;

  static Route<dynamic> onGenerateRoute(RouteSettings settings) {
    switch (settings.name) {
      case login:
        return MaterialPageRoute(builder: (_) => const LoginPage());
      case forgotPassword:
        return MaterialPageRoute(builder: (_) => const ForgotPasswordPage());
      case dashboard:
        return MaterialPageRoute(
          builder: (_) => const DashboardPage(),
          settings: settings,
        );
      case customers:
        return MaterialPageRoute(
          builder: (_) => const CustomersPage(),
          settings: settings,
        );
      case customerDetails:
        final customer = settings.arguments as CustomerModel?;
        return MaterialPageRoute(
          builder: (_) => CustomerDetailsPage(
            customer: customer ?? CustomerModel.sampleCustomers.first,
          ),
          settings: settings,
        );
      case customerNotPaid:
        final customer = settings.arguments as CustomerModel?;
        return MaterialPageRoute(
          builder: (_) => CustomerNotPaidPage(
            customer: customer,
          ),
          settings: settings,
        );
      case collectionSummary:
        return MaterialPageRoute(
          builder: (_) => const CollectionSummaryPage(),
          settings: settings,
        );
      case profile:
        final user = settings.arguments as UserModel?;
        return MaterialPageRoute(
          builder: (_) => ProfileScreen(user: user),
          settings: settings,
        );
      case myRoute:
        return MaterialPageRoute(
          builder: (_) => const MyRoutePage(),
          settings: settings,
        );
      case collectionSheet:
        return MaterialPageRoute(
          builder: (_) => const DailyCollectionSheetPage(),
          settings: settings,
        );
      case quickOrder:
        final customer = settings.arguments as CustomerModel?;
        return MaterialPageRoute(
          builder: (_) => QuickOrderPage(initialCustomer: customer),
          settings: settings,
        );
      case myOrders:
        return MaterialPageRoute(
          builder: (_) => const MyOrdersPage(),
          settings: settings,
        );
      case changePassword:
        return MaterialPageRoute(
          builder: (_) => const ChangePasswordPage(),
          settings: settings,
        );
      default:
        return MaterialPageRoute(
          builder: (_) => Scaffold(
            body: Center(
              child: Text('No route defined for ${settings.name}'),
            ),
          ),
        );
    }
  }
}

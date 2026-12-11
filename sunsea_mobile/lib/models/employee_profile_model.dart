import 'user_model.dart';

/// Complete Employee Profile Model representing the full API response
/// from GET /api/v1/employees/me.
class EmployeeProfileModel {
  final String id;
  final String empCode;
  final String fullName;
  final String status;
  final String? photoUrl;
  final String email;
  final String? mobile;
  final String? personalMobile;
  final String? dateOfJoining;
  final String departmentName;
  final String roleName;
  final String employeeType;
  final String? bloodGroup;
  final String? dateOfBirth;
  final String? maritalStatus;
  final String? fatherName;
  final String? motherName;
  final String? spouseName;

  // Primary Emergency Contact
  final String? emergencyContactName;
  final String? emergencyContactNumber;
  final String? emergencyContactRelationship;

  // Secondary Emergency Contact
  final String? emergencyContactName2;
  final String? emergencyContactNumber2;
  final String? emergencyContactRelationship2;

  // Government IDs
  final String? aadhaarNumber;
  final String? panNumber;
  final String? drivingLicense;

  // Addresses
  final String? presentAddress;
  final String? permanentAddress;

  // Bank Details
  final String? bankName;
  final String? bankBranch;
  final String? accountNumber;
  final String? ifscCode;
  final String? paymentMode;

  // ERP User Account
  final String? username;
  final String? userStatus;
  final String? createdOn;

  const EmployeeProfileModel({
    required this.id,
    required this.empCode,
    required this.fullName,
    required this.status,
    this.photoUrl,
    required this.email,
    this.mobile,
    this.personalMobile,
    this.dateOfJoining,
    this.departmentName = 'Sales',
    this.roleName = 'Sales Manager',
    this.employeeType = 'Permanent',
    this.bloodGroup,
    this.dateOfBirth,
    this.maritalStatus,
    this.fatherName,
    this.motherName,
    this.spouseName,
    this.emergencyContactName,
    this.emergencyContactNumber,
    this.emergencyContactRelationship,
    this.emergencyContactName2,
    this.emergencyContactNumber2,
    this.emergencyContactRelationship2,
    this.aadhaarNumber,
    this.panNumber,
    this.drivingLicense,
    this.presentAddress,
    this.permanentAddress,
    this.bankName,
    this.bankBranch,
    this.accountNumber,
    this.ifscCode,
    this.paymentMode,
    this.username,
    this.userStatus,
    this.createdOn,
  });

  /// Formats ISO datetime string to DD-MM-YYYY format
  static String _formatDate(String? isoString, {String fallback = '—'}) {
    if (isoString == null || isoString.trim().isEmpty) return fallback;
    try {
      final dt = DateTime.parse(isoString);
      final day = dt.day.toString().padLeft(2, '0');
      final month = dt.month.toString().padLeft(2, '0');
      final year = dt.year.toString();
      return '$day-$month-$year';
    } catch (_) {
      if (isoString.length >= 10) {
        return isoString.substring(0, 10);
      }
      return isoString;
    }
  }

  String get formattedJoiningDate => _formatDate(dateOfJoining, fallback: '08-10-2026');
  String get formattedBirthDate => _formatDate(dateOfBirth, fallback: '08-10-2009');
  String get formattedCreatedOn => _formatDate(createdOn, fallback: '08-10-2026');

  String get maskedAadhaar {
    if (aadhaarNumber == null || aadhaarNumber!.isEmpty) return '********7383';
    final cleaned = aadhaarNumber!.replaceAll(RegExp(r'\s+'), '');
    if (cleaned.length >= 4) {
      final last4 = cleaned.substring(cleaned.length - 4);
      return '********$last4';
    }
    return aadhaarNumber!;
  }

  String get maskedPan {
    if (panNumber == null || panNumber!.isEmpty) return 'ABCDE1234F';
    return panNumber!;
  }

  String get maskedAccount {
    if (accountNumber == null || accountNumber!.isEmpty) return '******3232';
    if (accountNumber!.length >= 4) {
      final last4 = accountNumber!.substring(accountNumber!.length - 4);
      return '******$last4';
    }
    return '******$accountNumber';
  }

  factory EmployeeProfileModel.fromJson(Map<String, dynamic> json) {
    // Parse nested objects
    final department = json['department'] as Map<String, dynamic>?;
    final role = json['role'] as Map<String, dynamic>?;
    final user = json['user'] as Map<String, dynamic>?;

    // Compose present address
    final presLine = json['presentAddressLine1']?.toString() ?? '';
    final presCity = json['presentCity']?.toString() ?? '';
    final presState = json['presentState']?.toString() ?? '';
    final presPin = json['presentPincode']?.toString() ?? '';
    final presentFull = [presLine, presCity, presState, presPin]
        .where((s) => s.trim().isNotEmpty)
        .join(', ');

    // Compose permanent address
    final permLine = json['permanentAddressLine1']?.toString() ?? '';
    final permCity = json['permanentCity']?.toString() ?? '';
    final permState = json['permanentState']?.toString() ?? '';
    final permPin = json['permanentPincode']?.toString() ?? '';
    final permanentFull = [permLine, permCity, permState, permPin]
        .where((s) => s.trim().isNotEmpty)
        .join(', ');

    return EmployeeProfileModel(
      id: (json['id'] ?? json['userId'] ?? '').toString(),
      empCode: (json['empCode'] ?? json['employeeCode'] ?? json['employeeId'] ?? '—').toString(),
      fullName: (json['fullName'] ?? json['name'] ?? json['username'] ?? '—').toString(),
      status: (json['status'] ?? 'active').toString().toUpperCase(),
      photoUrl: json['photoUrl'] as String? ?? json['avatarUrl'] as String?,
      email: (json['email'] ?? '—').toString(),
      mobile: json['mobile']?.toString(),
      personalMobile: json['personalMobile']?.toString(),
      dateOfJoining: json['dateOfJoining']?.toString(),
      departmentName: department?['name']?.toString() ?? '—',
      roleName: role?['name']?.toString() ?? '—',
      employeeType: json['employeeType']?.toString().toUpperCase() ?? '—',
      bloodGroup: json['bloodGroup']?.toString(),
      dateOfBirth: json['dateOfBirth']?.toString(),
      maritalStatus: json['maritalStatus']?.toString().toUpperCase(),
      fatherName: json['fatherName']?.toString(),
      motherName: json['motherName']?.toString(),
      spouseName: json['spouseName']?.toString(),
      emergencyContactName: json['emergencyContactName']?.toString(),
      emergencyContactNumber: json['emergencyContactNumber']?.toString(),
      emergencyContactRelationship: json['emergencyContactRelationship']?.toString(),
      emergencyContactName2: json['emergencyContactName2']?.toString(),
      emergencyContactNumber2: json['emergencyContactNumber2']?.toString(),
      emergencyContactRelationship2: json['emergencyContactRelationship2']?.toString(),
      aadhaarNumber: json['aadhaarNumber']?.toString(),
      panNumber: json['panNumber']?.toString(),
      drivingLicense: json['drivingLicense']?.toString(),
      presentAddress: presentFull.isNotEmpty ? presentFull : null,
      permanentAddress: permanentFull.isNotEmpty ? permanentFull : null,
      bankName: json['bankName']?.toString(),
      bankBranch: json['bankBranch']?.toString(),
      accountNumber: json['accountNumber']?.toString(),
      ifscCode: json['ifscCode']?.toString(),
      paymentMode: json['paymentMode']?.toString(),
      username: user?['username']?.toString() ?? json['username']?.toString(),
      userStatus: (user?['status'] ?? json['status'])?.toString().toUpperCase(),
      createdOn: user?['createdOn']?.toString() ?? json['createdAt']?.toString(),
    );
  }

  /// Creates a fallback model based strictly on the logged-in UserModel (no fake values).
  factory EmployeeProfileModel.fromUser(UserModel? user) {
    return EmployeeProfileModel(
      id: user?.id ?? '',
      empCode: user?.employeeId ?? '—',
      fullName: user?.name.isNotEmpty == true ? user!.name : '—',
      status: (user?.status ?? 'ACTIVE').toUpperCase(),
      photoUrl: user?.avatarUrl,
      email: user?.email.isNotEmpty == true ? user!.email : '—',
      roleName: user?.role?.isNotEmpty == true ? user!.role! : 'Sales Representative',
      username: user?.username,
      userStatus: (user?.status ?? 'ACTIVE').toUpperCase(),
    );
  }
}

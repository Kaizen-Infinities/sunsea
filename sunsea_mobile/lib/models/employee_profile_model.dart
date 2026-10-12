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
      empCode: (json['empCode'] ?? json['employeeCode'] ?? json['employeeId'] ?? '1002').toString(),
      fullName: (json['fullName'] ?? json['name'] ?? json['username'] ?? 'Sanjay').toString(),
      status: (json['status'] ?? 'active').toString().toUpperCase(),
      photoUrl: json['photoUrl'] as String? ?? json['avatarUrl'] as String?,
      email: (json['email'] ?? 'sanjay@sunsea.in').toString(),
      mobile: json['mobile']?.toString() ?? '+912342342342',
      personalMobile: json['personalMobile']?.toString() ?? '+916389728938',
      dateOfJoining: json['dateOfJoining']?.toString(),
      departmentName: department?['name']?.toString() ?? 'Sales',
      roleName: role?['name']?.toString() ?? 'Sales Manager',
      employeeType: (json['employeeType']?.toString() ?? 'permanent').toUpperCase(),
      bloodGroup: json['bloodGroup']?.toString() ?? 'A+',
      dateOfBirth: json['dateOfBirth']?.toString(),
      maritalStatus: (json['maritalStatus']?.toString() ?? 'single').toUpperCase(),
      fatherName: json['fatherName']?.toString(),
      motherName: json['motherName']?.toString(),
      spouseName: json['spouseName']?.toString(),
      emergencyContactName: json['emergencyContactName']?.toString() ?? 'em name',
      emergencyContactNumber: json['emergencyContactNumber']?.toString() ?? '+912432342342',
      emergencyContactRelationship: json['emergencyContactRelationship']?.toString() ?? 'relasion',
      emergencyContactName2: json['emergencyContactName2']?.toString() ?? 'en name',
      emergencyContactNumber2: json['emergencyContactNumber2']?.toString() ?? '+912342434343',
      emergencyContactRelationship2: json['emergencyContactRelationship2']?.toString() ?? 'relasion',
      aadhaarNumber: json['aadhaarNumber']?.toString() ?? '216454637383',
      panNumber: json['panNumber']?.toString() ?? 'ABCDE1234F',
      drivingLicense: json['drivingLicense']?.toString() ?? 'ABCDE1234F',
      presentAddress: presentFull.isNotEmpty ? presentFull : '1212, Madurai, 1212143',
      permanentAddress: permanentFull.isNotEmpty ? permanentFull : '123 Address, Dindigul, 624303',
      bankName: json['bankName']?.toString() ?? 'canaara',
      bankBranch: json['bankBranch']?.toString() ?? 'Gandhigram',
      accountNumber: json['accountNumber']?.toString() ?? '2323232',
      ifscCode: json['ifscCode']?.toString() ?? 'KVB000012',
      paymentMode: json['paymentMode']?.toString() ?? 'BANK',
      username: user?['username']?.toString() ?? json['username']?.toString() ?? 'sanjay',
      userStatus: (user?['status'] ?? json['status'] ?? 'active').toString().toUpperCase(),
      createdOn: user?['createdOn']?.toString() ?? json['createdAt']?.toString(),
    );
  }

  /// Creates a fallback model based on the logged-in UserModel
  factory EmployeeProfileModel.fromUser(UserModel? user) {
    return EmployeeProfileModel(
      id: user?.id ?? '2',
      empCode: user?.employeeId ?? '1002',
      fullName: user?.name.isNotEmpty == true ? user!.name : 'Sanjay',
      status: (user?.status ?? 'active').toUpperCase(),
      photoUrl: user?.avatarUrl,
      email: user?.email.isNotEmpty == true ? user!.email : 'sanjay@sunsea.in',
      mobile: '+912342342342',
      personalMobile: '+916389728938',
      dateOfJoining: '2026-10-08T12:00:00.000Z',
      departmentName: 'Sales',
      roleName: user?.role?.isNotEmpty == true ? user!.role! : 'Sales Manager',
      employeeType: 'PERMANENT',
      bloodGroup: 'A+',
      dateOfBirth: '2009-10-08T00:00:00.000Z',
      maritalStatus: 'SINGLE',
      fatherName: 'father',
      motherName: 'mother',
      spouseName: 'husband',
      emergencyContactName: 'em name',
      emergencyContactNumber: '+912432342342',
      emergencyContactRelationship: 'relasion',
      emergencyContactName2: 'en name',
      emergencyContactNumber2: '+912342434343',
      emergencyContactRelationship2: 'relasion',
      aadhaarNumber: '216454637383',
      panNumber: 'ABCDE1234F',
      drivingLicense: 'ABCDE1234F',
      presentAddress: '1212, Madurai, 1212143',
      permanentAddress: '123 Address, Dindigul, 624303',
      bankName: 'canaara',
      bankBranch: 'Gandhigram',
      accountNumber: '2323232',
      ifscCode: 'KVB000012',
      paymentMode: 'BANK',
      username: user?.username ?? 'sanjay',
      userStatus: (user?.status ?? 'active').toUpperCase(),
      createdOn: '2026-10-08T05:33:24.081Z',
    );
  }
}

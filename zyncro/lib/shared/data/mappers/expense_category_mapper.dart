import 'package:zyncro/shared/domain/categories/expense_category.dart';

abstract final class ExpenseCategoryFields {
  static const name = 'name';
  static const iconKey = 'iconKey';
  static const colorHex = 'colorHex';
}

abstract final class ExpenseCategoryMapper {
  static ExpenseCategory fromFirestore(Map<String, dynamic> map) =>
      ExpenseCategory(
        name: _str(map[ExpenseCategoryFields.name]) ?? '',
        iconKey: _str(map[ExpenseCategoryFields.iconKey]) ?? 'label',
        colorHex: _str(map[ExpenseCategoryFields.colorHex]) ?? '#4F7CFF',
      );

  static String? _str(Object? value) => value is String ? value : null;

  static Map<String, dynamic> toFirestore(ExpenseCategory category) => {
    ExpenseCategoryFields.name: category.name,
    ExpenseCategoryFields.iconKey: category.iconKey,
    ExpenseCategoryFields.colorHex: category.colorHex,
  };
}

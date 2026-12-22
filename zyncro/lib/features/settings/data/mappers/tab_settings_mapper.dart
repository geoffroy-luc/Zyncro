import 'package:zyncro/features/settings/domain/entities/tab_settings.dart';
import 'package:zyncro/shared/data/mappers/expense_category_mapper.dart';
import 'package:zyncro/shared/data/mappers/firestore_codec.dart';
import 'package:zyncro/shared/data/mappers/map_diff.dart';
import 'package:zyncro/shared/domain/categories/expense_category.dart';

/// Champs Firestore des réglages d'onglet (`groups/{gid}/config/tabSettings`).
abstract final class TabSettingsFields {
  static const customColors = 'customColors';
  static const hiddenBaseColors = 'hiddenBaseColors';
  static const homeThemeColor = 'homeThemeColor';
  static const calendarThemeColor = 'calendarThemeColor';
  static const notesThemeColor = 'notesThemeColor';
  static const expensesThemeColor = 'expensesThemeColor';
  static const chatThemeColor = 'chatThemeColor';
  static const chatBackgroundType = 'chatBackgroundType';
  static const chatBackgroundValue = 'chatBackgroundValue';
  static const expensesCurrency = 'expensesCurrency';
  static const expensesCategories = 'expensesCategories';

  /// Legacy (lecture seule) : anciennes catégories, simples noms.
  static const legacyExpensesCustomCategories = 'expensesCustomCategories';
  static const calendarDisplayMode = 'calendarDisplayMode';
  static const calendarCustomCategories = 'calendarCustomCategories';
  static const calendarFilters = 'calendarFilters';
  static const homePhotoUrl = 'homePhotoUrl';

  static const filterParticipantIds = 'participantIds';
  static const filterRecurrenceOnly = 'recurrenceOnly';
  static const filterCategory = 'category';
}

abstract final class TabSettingsMapper {
  /// Lecture **tolérante** : ce document unique est modifiable par tout
  /// membre et ne passe pas par `mapDocsSafely`. Une valeur au mauvais type
  /// faisait échouer le stream des réglages et cassait les onglets de tout
  /// l'espace ; elle est désormais remplacée par sa valeur par défaut.
  static TabSettings fromFirestore(Map<String, dynamic> map) {
    String? str(String key) => FirestoreCodec.stringOrNull(map[key]);
    List<String> strings(String key) =>
        FirestoreCodec.lenientStringList(map[key]);
    final rawCategories = map[TabSettingsFields.expensesCategories];
    final filters = FirestoreCodec.mapOrNull(
      map[TabSettingsFields.calendarFilters],
    );
    return TabSettings(
      customColors: strings(TabSettingsFields.customColors),
      hiddenBaseColors: strings(TabSettingsFields.hiddenBaseColors),
      homeThemeColor: str(TabSettingsFields.homeThemeColor),
      calendarThemeColor: str(TabSettingsFields.calendarThemeColor),
      notesThemeColor: str(TabSettingsFields.notesThemeColor),
      expensesThemeColor: str(TabSettingsFields.expensesThemeColor),
      chatThemeColor: str(TabSettingsFields.chatThemeColor),
      chatBackgroundType: str(TabSettingsFields.chatBackgroundType),
      chatBackgroundValue: str(TabSettingsFields.chatBackgroundValue),
      expensesCurrency: str(TabSettingsFields.expensesCurrency) ?? 'EUR',
      expensesCategories: rawCategories is List
          ? [
              for (final e in rawCategories)
                if (e is Map)
                  ExpenseCategoryMapper.fromFirestore(
                    Map<String, dynamic>.from(e),
                  ),
            ]
          : [
              ...defaultExpenseCategories,
              ...strings(TabSettingsFields.legacyExpensesCustomCategories).map(
                (name) => ExpenseCategory(
                  name: name,
                  iconKey: 'label',
                  colorHex: '#4F7CFF',
                ),
              ),
            ],
      calendarDisplayMode: str(TabSettingsFields.calendarDisplayMode) ?? 'band',
      calendarCustomCategories: strings(
        TabSettingsFields.calendarCustomCategories,
      ),
      calendarFilters: filters != null
          ? calendarFiltersFromFirestore(filters)
          : const CalendarFilters(),
      homePhotoUrl: str(TabSettingsFields.homePhotoUrl),
    );
  }

  static Map<String, dynamic> toFirestore(TabSettings s) => {
    TabSettingsFields.customColors: s.customColors,
    TabSettingsFields.hiddenBaseColors: s.hiddenBaseColors,
    TabSettingsFields.homeThemeColor: s.homeThemeColor,
    TabSettingsFields.calendarThemeColor: s.calendarThemeColor,
    TabSettingsFields.notesThemeColor: s.notesThemeColor,
    TabSettingsFields.expensesThemeColor: s.expensesThemeColor,
    TabSettingsFields.chatThemeColor: s.chatThemeColor,
    TabSettingsFields.chatBackgroundType: s.chatBackgroundType,
    TabSettingsFields.chatBackgroundValue: s.chatBackgroundValue,
    TabSettingsFields.expensesCurrency: s.expensesCurrency,
    TabSettingsFields.expensesCategories: s.expensesCategories
        .map(ExpenseCategoryMapper.toFirestore)
        .toList(),
    TabSettingsFields.calendarDisplayMode: s.calendarDisplayMode,
    TabSettingsFields.calendarCustomCategories: s.calendarCustomCategories,
    TabSettingsFields.calendarFilters: calendarFiltersToFirestore(
      s.calendarFilters,
    ),
    TabSettingsFields.homePhotoUrl: s.homePhotoUrl,
  };

  static CalendarFilters calendarFiltersFromFirestore(
    Map<String, dynamic> map,
  ) {
    return CalendarFilters(
      participantIds: FirestoreCodec.lenientStringList(
        map[TabSettingsFields.filterParticipantIds],
      ),
      recurrenceOnly:
          FirestoreCodec.boolOrNull(
            map[TabSettingsFields.filterRecurrenceOnly],
          ) ??
          false,
      category: FirestoreCodec.stringOrNull(
        map[TabSettingsFields.filterCategory],
      ),
    );
  }

  static Map<String, dynamic> calendarFiltersToFirestore(CalendarFilters f) => {
    TabSettingsFields.filterParticipantIds: f.participantIds,
    TabSettingsFields.filterRecurrenceOnly: f.recurrenceOnly,
    TabSettingsFields.filterCategory: f.category,
  };

  /// Champs de premier niveau qui diffèrent entre [from] (état vu par
  /// l'appelant) et [to] (état voulu) : seuls ceux-là sont écrits
  /// (BUGS_FOUND G1 — écrire la carte complète écrasait les modifications
  /// concurrentes et, pendant un chargement, réinitialisait tous les onglets).
  static Map<String, dynamic> changedFields(TabSettings from, TabSettings to) =>
      changedEntries(toFirestore(from), toFirestore(to));
}

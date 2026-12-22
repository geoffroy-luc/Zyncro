// Données hostiles écrites hors de l'app (script avec un compte membre) ou
// saisies piégées : aucune ne doit faire planter un écran partagé.
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zyncro/features/calendar/data/mappers/event_mapper.dart';
import 'package:zyncro/features/expenses/data/mappers/expense_mapper.dart';
import 'package:zyncro/features/expenses/domain/services/balance_calculator.dart';
import 'package:zyncro/features/expenses/domain/services/money.dart';
import 'package:zyncro/features/groups/data/mappers/group_mapper.dart';
import 'package:zyncro/features/groups/data/mappers/group_member_mapper.dart';
import 'package:zyncro/features/notes/data/mappers/note_mapper.dart';
import 'package:zyncro/features/settings/data/mappers/tab_settings_mapper.dart';

Map<String, dynamic> _expense({Object? amount = 42.5, Object? split}) => {
  'groupId': 'g1',
  'title': 'Courses',
  'amount': amount,
  'paidBy': 'alice',
  'splitWith': ['alice', 'bob'],
  'date': Timestamp.fromMillisecondsSinceEpoch(0),
  'createdBy': 'alice',
  'createdAt': Timestamp.fromMillisecondsSinceEpoch(0),
  'splitType': 'amount',
  'splitAmounts': split,
};

void main() {
  group('saisie de montant', () {
    test('« NaN », « Infinity » et « 1e400 » ne sont pas des montants', () {
      for (final input in ['NaN', 'Infinity', '-Infinity', '1e400']) {
        expect(parseAmountInput(input), isNull, reason: input);
      }
      expect(parseAmountInput('12,5'), 12.5);
    });

    test('isValidEntryAmount : fini, > 0, au plus 999 999,99', () {
      expect(isValidEntryAmount(double.nan), isFalse);
      expect(isValidEntryAmount(double.infinity), isFalse);
      expect(isValidEntryAmount(0), isFalse);
      expect(isValidEntryAmount(-3), isFalse);
      expect(isValidEntryAmount(1e300), isFalse);
      expect(isValidEntryAmount(maxEntryAmount), isTrue);
      expect(isValidEntryAmount(0.01), isTrue);
    });
  });

  group('calculs en centimes', () {
    test('toCents ne lève plus sur NaN / infini et borne les montants', () {
      expect(toCents(double.nan), 0);
      expect(toCents(double.infinity), 0);
      expect(toCents(1e300), toCents(maxStoredAmount));
    });

    test('allocateCents ignore un poids infini ou NaN', () {
      final s = allocateCents(1000, {
        'a': double.infinity,
        'b': double.nan,
        'c': 1.0,
      });
      expect(s, {'a': 0, 'b': 0, 'c': 1000});
    });
  });

  group('dépense hostile', () {
    test('montant NaN, infini ou absurde : document rejeté par le mapper', () {
      for (final amount in [double.nan, double.infinity, 1e300]) {
        expect(
          () => ExpenseMapper.fromFirestore('e', _expense(amount: amount)),
          throwsArgumentError,
          reason: '$amount',
        );
      }
    });

    test('une part non finie est ignorée, les soldes restent calculables', () {
      final e = ExpenseMapper.fromFirestore(
        'e',
        _expense(split: {'alice': double.nan, 'bob': 42.5}),
      );
      expect(e.splitAmounts, {'bob': 42.5});
      final balances = computeBalances([e]);
      expect(balances['alice'], 42.5);
      expect(balances['bob'], -42.5);
    });
  });

  group('documents partagés aux mauvais types', () {
    test('groupe : reste listé avec des valeurs par défaut', () {
      final g = GroupMapper.fromFirestore('g1', {
        'name': 'Coloc',
        'emoji': 0,
        'photoUrl': false,
        'description': ['x'],
        'memberIds': ['alice', 3],
        'createdBy': 'alice',
        'createdAt': 'hier',
        'inviteCode': 12,
      });
      expect(g.name, 'Coloc');
      expect(g.emoji, isNull);
      expect(g.photoUrl, isNull);
      expect(g.description, isNull);
      expect(g.memberIds, ['alice']);
      expect(g.inviteCode, isNull);
    });

    test('membre : reste visible, uid repris de l\'id du document', () {
      final m = GroupMemberMapper.fromFirestore({
        'uid': 7,
        'displayName': 0,
        'role': true,
        'showProfilePhoto': 'oui',
        'lastReadAt': 'x',
      }, fallbackUid: 'bob');
      expect(m.uid, 'bob');
      expect(m.displayName, 'Membre');
      expect(m.role, 'member');
      expect(m.showProfilePhoto, isTrue);
      expect(m.lastReadAt, isNull);
    });

    test('réglages d\'onglets : valeurs invalides remplacées par défaut', () {
      final s = TabSettingsMapper.fromFirestore({
        'expensesCurrency': 5,
        'customColors': ['#123456', 1],
        'chatThemeColor': {'x': 1},
        'expensesCategories': [
          'pas une map',
          {'name': 'Courses', 'iconKey': 3},
        ],
        'calendarFilters': 'x',
        'calendarDisplayMode': 1,
      });
      expect(s.expensesCurrency, 'EUR');
      expect(s.customColors, ['#123456']);
      expect(s.chatThemeColor, isNull);
      expect(s.expensesCategories.single.name, 'Courses');
      expect(s.expensesCategories.single.iconKey, 'label');
      expect(s.calendarFilters.participantIds, isEmpty);
      expect(s.calendarFilters.recurrenceOnly, isFalse);
      expect(s.calendarFilters.category, isNull);
      expect(s.calendarDisplayMode, 'band');
    });
  });

  group('éléments piégés dans une liste (non contrôlables par les rules)', () {
    final date = Timestamp.fromMillisecondsSinceEpoch(0);

    test('checklist : la note reste lisible, seul l’élément est ignoré', () {
      final note = NoteMapper.fromFirestore('n1', {
        'groupId': 'g1',
        'title': 'Liste',
        'content': '',
        'isChecklist': true,
        'checklist': [
          {'text': 'Pain', 'done': true},
          'x',
          {'text': 5, 'done': 'oui'},
        ],
        'createdBy': 'alice',
        'createdAt': date,
        'updatedAt': date,
      });
      expect(note.checklist.map((i) => (i.text, i.done)), [
        ('Pain', true),
        ('', false),
      ]);
    });

    test('participants d’un événement et répartition d’une dépense', () {
      final event = EventMapper.fromFirestore('e1', {
        'groupId': 'g1',
        'title': 'Dîner',
        'startDate': date,
        'createdBy': 'alice',
        'createdAt': date,
        'participantIds': ['alice', 3, null],
      });
      expect(event.participantIds, ['alice']);

      final expense = ExpenseMapper.fromFirestore('d1', {
        ..._expense(split: {'alice': 42.5}),
        'splitWith': ['alice', 3],
      });
      expect(expense.splitWith, ['alice']);
    });
  });
}

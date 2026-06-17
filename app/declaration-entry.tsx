import { supabase } from '@/utils/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

import { useAppTheme } from '@/providers/AppThemeProvider';

type Item = {
  key: string;
  label: string;
  quantity: number;
};

const INITIAL_ITEMS: Item[] = [
  { key: 'plastic_food', label: 'Plastic Wrapped Food', quantity: 0 },
  { key: 'canned_food', label: 'Canned Food', quantity: 0 },
  { key: 'paper_food', label: 'Paper Wrapped Food', quantity: 0 },
  { key: 'clothing', label: 'Clothing', quantity: 0 },
  { key: 'batteries', label: 'Batteries', quantity: 0 },
  { key: 'torchlight', label: 'Torchlight / Headlamp', quantity: 0 },
  { key: 'cookware', label: 'Cooking Equipment', quantity: 0 },
  { key: 'tent', label: 'Tent / Rope / Groundsheet', quantity: 0 },
  { key: 'plastic_bottle', label: 'Plastic Bottles', quantity: 0 },
  { key: 'toiletries', label: 'Toiletries', quantity: 0 },
];

export default function DeclarationEntryScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { scheme, theme } = useAppTheme();
  const isDark = scheme === 'dark';
  const colors = theme.colors;
  const isCompact = width < 380;
  const [items, setItems] = useState<Item[]>(INITIAL_ITEMS);
  const [loading, setLoading] = useState(false);

  const increment = (index: number) => {
    const updated = [...items];
    updated[index].quantity += 1;
    setItems(updated);
  };

  const decrement = (index: number) => {
    const updated = [...items];
    if (updated[index].quantity > 0) {
      updated[index].quantity -= 1;
      setItems(updated);
    }
  };

  const submitDeclarationItems = async () => {
    try {
      setLoading(true);

      const hikerId = await AsyncStorage.getItem('hiker_id');
      const sessionId = await AsyncStorage.getItem('session_id');

      if (!hikerId || !sessionId) {
        Alert.alert('Error', 'Hiker information not found.');
        return;
      }

      let { data: declaration, error } = await supabase
        .from('declarations')
        .select('id')
        .eq('hiker_id', Number(hikerId))
        .eq('session_id', sessionId)
        .eq('status', 'IN_PROGRESS')
        .maybeSingle();

      if (error) {
        Alert.alert('Error', 'Failed to retrieve declaration.');
        return;
      }

      if (!declaration) {
        const { data: newDec, error: createError } = await supabase
          .from('declarations')
          .insert({
            hiker_id: Number(hikerId),
            session_id: sessionId,
            status: 'IN_PROGRESS',
            entry_submitted_at: new Date().toISOString(),
          })
          .select('id')
          .single();

        if (createError || !newDec) {
          Alert.alert('Error', 'Failed to create declaration.');
          return;
        }

        declaration = newDec;
      }

      const { error: deleteOldItemsError } = await supabase
        .from('declaration_items')
        .delete()
        .eq('declaration_id', declaration.id);

      if (deleteOldItemsError) {
        Alert.alert('Error', 'Failed to reset old declaration items.');
        return;
      }

      const itemsToInsert = items
        .filter((i) => i.quantity > 0)
        .map((i) => ({
          declaration_id: declaration.id,
          item_type: i.label,
          entry_quantity: i.quantity,
        }));

      if (itemsToInsert.length > 0) {
        const { error: itemError } = await supabase
          .from('declaration_items')
          .insert(itemsToInsert);

        if (itemError) {
          Alert.alert('Error', 'Failed to save declaration items.');
          return;
        }
      }

      await AsyncStorage.setItem('tracking_active', 'true');

      Alert.alert(
        'Hike Started',
        'Declaration successful. Live tracking has been activated.'
      );

      setTimeout(() => {
        router.replace('/map');
      }, 100);
    } catch (err) {
      console.error('DECLARATION ERROR:', err);
      Alert.alert('Error', 'Network error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.shell}>
          <View style={styles.header}>
            <Text style={[styles.step, { color: colors.chart2 }]}>
              Step 2 of 3
            </Text>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Entry Declaration
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Declare every tracked item before entering the trail with a
              clearer, theme-aware checklist.
            </Text>
          </View>

          {items.map((item, index) => (
            <View
              key={item.key}
              style={[
                styles.itemCard,
                isCompact && styles.itemCardCompact,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.itemLabel, { color: colors.cardForeground }]}>
                {item.label}
              </Text>

              <View style={styles.counter}>
                <TouchableOpacity
                  style={[styles.counterBtn, { backgroundColor: colors.secondary }]}
                  onPress={() => decrement(index)}
                >
                  <Text style={[styles.counterText, { color: colors.foreground }]}>
                    -
                  </Text>
                </TouchableOpacity>

                <Text style={[styles.qty, { color: colors.foreground }]}>
                  {item.quantity}
                </Text>

                <TouchableOpacity
                  style={[styles.counterBtn, { backgroundColor: colors.primary }]}
                  onPress={() => increment(index)}
                >
                  <Text
                    style={[styles.counterText, { color: colors.primaryForeground }]}
                  >
                    +
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}

          <TouchableOpacity
            style={[
              styles.submitBtn,
              { backgroundColor: colors.primary },
              loading && styles.submitBtnDisabled,
            ]}
            onPress={submitDeclarationItems}
            disabled={loading}
          >
            <Text style={[styles.submitText, { color: colors.primaryForeground }]}>
              {loading ? 'Submitting...' : 'Submit Entry Declaration'}
            </Text>
          </TouchableOpacity>

          <Text
            style={[
              styles.footerNote,
              { color: isDark ? colors.mutedForeground : colors.mutedForeground },
            ]}
          >
            Tip: only include what you actually bring to make the exit check
            easier.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingVertical: 20,
  },
  shell: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  header: {
    marginBottom: 20,
    gap: 8,
  },
  step: {
    fontWeight: '700',
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  itemCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  itemCardCompact: {
    alignItems: 'flex-start',
    flexDirection: 'column',
  },
  itemLabel: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    lineHeight: 22,
  },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
  },
  counterBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterText: {
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 22,
  },
  qty: {
    minWidth: 34,
    textAlign: 'center',
    marginHorizontal: 12,
    fontSize: 16,
    fontWeight: '700',
  },
  submitBtn: {
    padding: 16,
    borderRadius: 18,
    marginTop: 6,
    marginBottom: 10,
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitText: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
  },
  footerNote: {
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 10,
  },
});

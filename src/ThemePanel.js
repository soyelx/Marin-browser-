import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEMES } from './constants';

export function ThemePanel({ activeThemeKey, onSelect, onDone }) {
  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text style={styles.title}>Theme</Text>
        <TouchableOpacity onPress={onDone}>
          <Text style={styles.done}>Done</Text>
        </TouchableOpacity>
      </View>
      {Object.values(THEMES).map((t) => (
        <TouchableOpacity key={t.key} style={styles.row} onPress={() => onSelect(t.key)}>
          <View style={[styles.swatch, { backgroundColor: t.accent }]} />
          <Text style={styles.rowTitle}>{t.label}</Text>
          {activeThemeKey === t.key && <Ionicons name="checkmark" size={18} color="#007AFF" style={{ marginLeft: 'auto' }} />}
        </TouchableOpacity>
      ))}
    </View>
  );
}

// True system-wide "Private DNS" (DNS-over-TLS, e.g. dns.google) is an Android OS
// setting — a browser app cannot change or enforce it per-app without a VPN service
// or root. This row is honest about that: it explains the limitation and deep-links
// the user straight to Android's network settings to turn it on themselves.
export function openPrivateDnsSettings() {
  if (Platform.OS === 'android') {
    Linking.sendIntent
      ? Linking.sendIntent('android.settings.WIRELESS_SETTINGS').catch(() => Linking.openSettings())
      : Linking.openSettings();
  } else {
    Linking.openSettings();
  }
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingBottom: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#d1d1d6' },
  title: { fontSize: 17, fontWeight: '600' },
  done: { fontSize: 16, color: '#007AFF', fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#eee' },
  rowTitle: { fontSize: 15, color: '#000' },
  swatch: { width: 20, height: 20, borderRadius: 10, marginRight: 14 },
});

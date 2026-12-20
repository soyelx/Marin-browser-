import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function FraudWarning({ url, reason, onGoBack, onProceedAnyway }) {
  return (
    <View style={styles.wrap}>
      <Ionicons name="warning" size={56} color="#ff3b30" />
      <Text style={styles.title}>Ye website suspicious lag rahi hai</Text>
      <Text style={styles.url} numberOfLines={2}>{url}</Text>
      <Text style={styles.reason}>{reason}</Text>
      <Text style={styles.note}>
        Ye sirf ek local heuristic check hai, Google ke official threat database jaisa nahi —
        apna password ya payment details daalne se pehle URL dhyan se check karein.
      </Text>
      <TouchableOpacity style={styles.backBtn} onPress={onGoBack}>
        <Text style={styles.backBtnText}>Wapas jao (suggested)</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.proceedBtn} onPress={onProceedAnyway}>
        <Text style={styles.proceedBtnText}>Phir bhi jaari rakhein</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#1c1c1e', alignItems: 'center', justifyContent: 'center', padding: 28 },
  title: { color: '#fff', fontSize: 19, fontWeight: '700', marginTop: 16, textAlign: 'center' },
  url: { color: '#ff9f9f', fontSize: 13, marginTop: 10, textAlign: 'center' },
  reason: { color: '#d0d0d8', fontSize: 14, marginTop: 14, textAlign: 'center', lineHeight: 20 },
  note: { color: '#8e8e93', fontSize: 11, marginTop: 14, textAlign: 'center', lineHeight: 16 },
  backBtn: { backgroundColor: '#ff3b30', borderRadius: 10, paddingVertical: 13, paddingHorizontal: 30, marginTop: 26, width: '100%', alignItems: 'center' },
  backBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  proceedBtn: { marginTop: 14, paddingVertical: 8 },
  proceedBtnText: { color: '#8e8e93', fontSize: 13 },
});

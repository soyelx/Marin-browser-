import React from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function HistoryPanel({ history, onOpen, onClearAll, onDone }) {
  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text style={styles.title}>History</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={onClearAll} style={{ marginRight: 16 }}>
            <Ionicons name="trash-outline" size={20} color="#ff3b30" />
          </TouchableOpacity>
          <TouchableOpacity onPress={onDone}>
            <Text style={styles.done}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
      {history.length === 0 ? (
        <Text style={styles.empty}>Abhi koi history nahi hai.</Text>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item, idx) => item.url + idx}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.row} onPress={() => onOpen(item.url)}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.rowTitle}>{item.title || item.url}</Text>
                <Text numberOfLines={1} style={styles.rowUrl}>{item.url}</Text>
                <Text style={styles.rowTime}>{new Date(item.visitedAt).toLocaleString()}</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '75%', paddingBottom: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#d1d1d6' },
  title: { fontSize: 17, fontWeight: '600' },
  done: { fontSize: 16, color: '#007AFF', fontWeight: '600' },
  row: { paddingVertical: 10, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#eee' },
  rowTitle: { fontSize: 15, fontWeight: '500', color: '#000' },
  rowUrl: { fontSize: 12, color: '#8e8e93', marginTop: 1 },
  rowTime: { fontSize: 11, color: '#b0b0b8', marginTop: 2 },
  empty: { textAlign: 'center', color: '#8e8e93', padding: 30 },
});

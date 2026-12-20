import React from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// downloads: [{ id, filename, progress, formattedTotal, done, uri, error }]
export default function DownloadsPanel({ downloads, onOpenFile, onDone }) {
  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text style={styles.title}>Downloads</Text>
        <TouchableOpacity onPress={onDone}>
          <Text style={styles.done}>Done</Text>
        </TouchableOpacity>
      </View>
      {downloads.length === 0 ? (
        <Text style={styles.empty}>Abhi koi download nahi hai. Kisi video page par floating download button dikhega.</Text>
      ) : (
        <FlatList
          data={downloads}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.row} onPress={() => item.done && onOpenFile(item)}>
              <Ionicons
                name={item.error ? 'alert-circle' : item.done ? 'checkmark-circle' : 'cloud-download-outline'}
                size={22}
                color={item.error ? '#ff3b30' : item.done ? '#34c759' : '#007AFF'}
                style={{ marginRight: 10 }}
              />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.rowTitle}>{item.filename}</Text>
                <Text style={styles.rowSub}>
                  {item.error ? 'Download fail hua' : item.done ? `Complete — ${item.formattedTotal || ''}` : `${Math.round((item.progress || 0) * 100)}% — ${item.formattedTotal || ''}`}
                </Text>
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
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#eee' },
  rowTitle: { fontSize: 15, fontWeight: '500', color: '#000' },
  rowSub: { fontSize: 12, color: '#8e8e93', marginTop: 2 },
  empty: { textAlign: 'center', color: '#8e8e93', padding: 30 },
});

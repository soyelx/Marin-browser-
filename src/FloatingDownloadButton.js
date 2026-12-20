import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// video: { id, src, top, left, right, bottom, width, height, inView }
// downloadState: undefined | { progress, formattedTotal } | { done: true } | { error: true }
export default function FloatingDownloadButton({ video, downloadState, onPress }) {
  if (!video || !video.inView) return null;

  // Place the button just inside the top-right corner of the video, so it never
  // sits on top of the center play/pause controls.
  const top = Math.max(8, video.top + 10);
  const left = Math.min(video.right - 54, (video.left + video.right) / 2 + video.width / 2 - 54);

  const inProgress = downloadState && typeof downloadState.progress === 'number' && !downloadState.done;

  return (
    <View style={[styles.wrap, { top, left }]} pointerEvents="box-none">
      <TouchableOpacity
        style={[styles.button, downloadState?.done && styles.buttonDone]}
        onPress={onPress}
        disabled={inProgress}
        activeOpacity={0.85}
      >
        {inProgress ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : downloadState?.done ? (
          <Ionicons name="checkmark" size={20} color="#fff" />
        ) : (
          <Ionicons name="arrow-down-circle" size={26} color="#fff" />
        )}
      </TouchableOpacity>
      {inProgress && (
        <View style={styles.progressPill}>
          <Text style={styles.progressText}>{Math.round(downloadState.progress * 100)}%</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', alignItems: 'center', zIndex: 20 },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  buttonDone: { backgroundColor: '#34c759' },
  progressPill: {
    marginTop: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  progressText: { color: '#fff', fontSize: 11, fontWeight: '600' },
});

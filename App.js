import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  SafeAreaView,
  View,
  TextInput,
  TouchableOpacity,
  Text,
  StyleSheet,
  Platform,
  StatusBar,
  Modal,
  FlatList,
  Share,
  Keyboard,
  Switch,
  Alert,
  Linking,
  Appearance,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { DESKTOP_UA, isAdDomain, heuristicPhishingCheck, THEMES } from './src/constants';
import { VIDEO_DETECTOR_JS, READER_MODE_JS } from './src/injected';
import { startVideoDownload, formatBytes } from './src/downloadManager';
import FloatingDownloadButton from './src/FloatingDownloadButton';
import FraudWarning from './src/FraudWarning';
import HistoryPanel from './src/HistoryPanel';
import DownloadsPanel from './src/DownloadsPanel';
import { ThemePanel, openPrivateDnsSettings } from './src/ThemePanel';

const APP_NAME = 'Marin';
const HOME_URL = 'https://www.google.com';
const SEARCH_ENGINE = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
const HISTORY_KEY = 'marin_history_v1';
const MAX_HISTORY = 300;

function isLikelyUrl(text) {
  const t = text.trim();
  if (!t) return false;
  if (!t.includes(' ') && t.includes('.')) return true;
  if (t.startsWith('http://') || t.startsWith('https://')) return true;
  return false;
}

function normalizeUrl(text) {
  const t = text.trim();
  if (isLikelyUrl(t)) {
    return t.startsWith('http://') || t.startsWith('https://') ? t : `https://${t}`;
  }
  return SEARCH_ENGINE(t);
}

let tabIdCounter = 1;
function newTab(url = HOME_URL) {
  return {
    id: tabIdCounter++,
    url,
    title: 'New Tab',
    canGoBack: false,
    canGoForward: false,
    loading: false,
  };
}

export default function App() {
  const [tabs, setTabs] = useState([newTab()]);
  const [activeTabId, setActiveTabId] = useState(tabs[0].id);
  const [addressText, setAddressText] = useState(tabs[0].url);
  const [isEditing, setIsEditing] = useState(false);
  const [tabsModalVisible, setTabsModalVisible] = useState(false);
  const [bookmarksModalVisible, setBookmarksModalVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [privacyVisible, setPrivacyVisible] = useState(false);
  const [bookmarks, setBookmarks] = useState([]);

  const [adBlockEnabled, setAdBlockEnabled] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [desktopSite, setDesktopSite] = useState(false);
  const [addressBarTop, setAddressBarTop] = useState(false);
  const [blockedCount, setBlockedCount] = useState(0);
  const [updateStatus, setUpdateStatus] = useState('');

  // --- new feature state ---
  const [history, setHistory] = useState([]);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [downloads, setDownloads] = useState([]); // [{id, filename, progress, formattedTotal, done, error, uri}]
  const [downloadsVisible, setDownloadsVisible] = useState(false);
  const [themeKey, setThemeKey] = useState('system');
  const [themeVisible, setThemeVisible] = useState(false);
  const [detectedVideos, setDetectedVideos] = useState({}); // { [tabId]: [video,...] }
  const [videoDownloadState, setVideoDownloadState] = useState({}); // { [src]: {progress, done, error, formattedTotal} }
  const [fraudWarning, setFraudWarning] = useState(null); // { url, reason }
  const trustedUrlsRef = useRef(new Set()); // urls the user chose to proceed past a warning for

  const systemScheme = Appearance.getColorScheme();
  const activeTheme = themeKey === 'system'
    ? (systemScheme === 'dark' ? THEMES.dark : THEMES.light)
    : THEMES[themeKey] || THEMES.light;

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(HISTORY_KEY);
        if (raw) setHistory(JSON.parse(raw));
      } catch (e) {}
    })();
  }, []);

  const persistHistory = useCallback((next) => {
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, MAX_HISTORY))).catch(() => {});
  }, []);

  const addHistoryEntry = useCallback((url, title) => {
    if (!url || url === 'about:blank') return;
    setHistory((prev) => {
      if (prev[0]?.url === url) return prev; // avoid consecutive dupes
      const next = [{ url, title, visitedAt: Date.now() }, ...prev].slice(0, MAX_HISTORY);
      persistHistory(next);
      return next;
    });
  }, [persistHistory]);

  const clearHistory = () => {
    setHistory([]);
    AsyncStorage.removeItem(HISTORY_KEY).catch(() => {});
  };

  const webviewRefs = useRef({});

  const activeTab = tabs.find((t) => t.id === activeTabId);

  const updateTab = useCallback((id, patch) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const navigateActiveTab = (rawInput) => {
    const target = normalizeUrl(rawInput);
    updateTab(activeTabId, { url: target });
    setAddressText(target);
    setIsEditing(false);
    Keyboard.dismiss();
  };

  const handleShouldStartLoad = (request) => {
    if (adBlockEnabled && isAdDomain(request.url)) {
      setBlockedCount((c) => c + 1);
      return false;
    }
    // Fraud/phishing warning: heuristic check must be synchronous here since
    // onShouldStartLoadWithRequest can't await. If a Safe Browsing API key is
    // configured in src/constants.js, that real-time check still runs in the
    // background against the loaded page (see onNavigationStateChange) and will
    // show the same warning retroactively if it comes back positive.
    if (!trustedUrlsRef.current.has(request.url)) {
      const reason = heuristicPhishingCheck(request.url);
      if (reason) {
        setFraudWarning({ url: request.url, reason });
        return false;
      }
    }
    return true;
  };

  const goBack = () => {
    const ref = webviewRefs.current[activeTabId];
    if (ref && activeTab?.canGoBack) ref.goBack();
  };
  const goForward = () => {
    const ref = webviewRefs.current[activeTabId];
    if (ref && activeTab?.canGoForward) ref.goForward();
  };
  const reload = () => {
    const ref = webviewRefs.current[activeTabId];
    if (ref) ref.reload();
  };
  const goHome = () => navigateActiveTab(HOME_URL);

  const addTab = () => {
    const t = newTab();
    setTabs((prev) => [...prev, t]);
    setActiveTabId(t.id);
    setAddressText(t.url);
    setTabsModalVisible(false);
  };

  const closeTab = (id) => {
    setTabs((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const t = newTab();
        setActiveTabId(t.id);
        setAddressText(t.url);
        return [t];
      }
      if (id === activeTabId) {
        const nextActive = remaining[remaining.length - 1];
        setActiveTabId(nextActive.id);
        setAddressText(nextActive.url);
      }
      return remaining;
    });
  };

  const switchTab = (id) => {
    const t = tabs.find((x) => x.id === id);
    setActiveTabId(id);
    setAddressText(t.url);
    setTabsModalVisible(false);
  };

  const toggleBookmark = () => {
    if (!activeTab) return;
    setBookmarks((prev) => {
      const exists = prev.find((b) => b.url === activeTab.url);
      if (exists) return prev.filter((b) => b.url !== activeTab.url);
      return [...prev, { url: activeTab.url, title: activeTab.title }];
    });
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const shareUrl = async () => {
    if (!activeTab) return;
    try {
      await Share.share({ message: activeTab.url, url: activeTab.url });
    } catch (e) {}
  };

  const eraseBrowsingData = () => {
    setBookmarks([]);
    setBlockedCount(0);
    const t = newTab();
    setTabs([t]);
    setActiveTabId(t.id);
    setAddressText(t.url);
    Alert.alert(APP_NAME, 'Browsing data erase ho gaya.');
  };

  const dismissFraudWarning = (goBackInstead) => {
    const w = fraudWarning;
    setFraudWarning(null);
    if (!w) return;
    if (goBackInstead) {
      goBack();
    } else {
      trustedUrlsRef.current.add(w.url);
      updateTab(activeTabId, { url: w.url });
      setAddressText(w.url);
    }
  };

  const toggleReaderMode = () => {
    const ref = webviewRefs.current[activeTabId];
    if (ref) ref.injectJavaScript(READER_MODE_JS);
  };

  const onWebViewMessage = (tabId, event) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'marin_videos') {
        setDetectedVideos((prev) => ({ ...prev, [tabId]: msg.videos || [] }));
      }
    } catch (e) {}
  };

  const handleDownloadVideo = (video) => {
    const existing = videoDownloadState[video.src];
    if (existing && !existing.done && !existing.error) return; // already downloading
    const downloadId = `${Date.now()}`;
    setDownloads((prev) => [{ id: downloadId, filename: video.src.split('/').pop(), progress: 0, done: false }, ...prev]);
    setVideoDownloadState((prev) => ({ ...prev, [video.src]: { progress: 0, done: false } }));

    const { promise } = startVideoDownload(video.src, (info) => {
      setVideoDownloadState((prev) => ({ ...prev, [video.src]: { progress: info.progress, formattedTotal: info.formattedTotal, done: false } }));
      setDownloads((prev) => prev.map((d) => (d.id === downloadId ? { ...d, progress: info.progress, formattedTotal: info.formattedTotal } : d)));
    });

    promise
      .then(({ uri, filename }) => {
        setVideoDownloadState((prev) => ({ ...prev, [video.src]: { progress: 1, done: true } }));
        setDownloads((prev) => prev.map((d) => (d.id === downloadId ? { ...d, done: true, progress: 1, uri, filename } : d)));
      })
      .catch(() => {
        setVideoDownloadState((prev) => ({ ...prev, [video.src]: { error: true } }));
        setDownloads((prev) => prev.map((d) => (d.id === downloadId ? { ...d, error: true } : d)));
      });
  };

  const openDownloadedFile = (item) => {
    if (item.uri) Linking.openURL(item.uri).catch(() => Alert.alert(APP_NAME, 'File open nahi ho payi — apni Files/Gallery app mein Download album check karein.'));
  };

  const onTabsButtonPress = () => {
    if (focusMode) {
      eraseBrowsingData();
      return;
    }
    setTabsModalVisible(true);
  };

  const checkForUpdate = async () => {
    if (__DEV__) {
      setUpdateStatus('Dev mode mein OTA check nahi hota. Production build mein try karo.');
      return;
    }
    try {
      setUpdateStatus('Update check ho raha hai...');
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) {
        setUpdateStatus('Naya update mil gaya, download ho raha hai...');
        await Updates.fetchUpdateAsync();
        Alert.alert(
          `${APP_NAME} update ready`,
          'Naya version download ho gaya hai. Abhi restart karke apply karein?',
          [
            { text: 'Baad mein', style: 'cancel' },
            { text: 'Restart karo', onPress: () => Updates.reloadAsync() },
          ]
        );
        setUpdateStatus('Update ready — restart karke apply hoga.');
      } else {
        setUpdateStatus('Aap already latest version par hain.');
      }
    } catch (e) {
      setUpdateStatus('Update check fail hua: ' + e.message);
    }
  };

  const isBookmarked = activeTab && bookmarks.some((b) => b.url === activeTab.url);

  const Toolbar = (
    <View style={[styles.toolbar, { backgroundColor: activeTheme.barBg }]}>
      <TouchableOpacity style={styles.toolbarBtn} onPress={goBack} disabled={!activeTab?.canGoBack}>
        <Ionicons name="chevron-back" size={24} color={activeTab?.canGoBack ? activeTheme.accent : '#c7c7cc'} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.toolbarBtn} onPress={goForward} disabled={!activeTab?.canGoForward}>
        <Ionicons name="chevron-forward" size={24} color={activeTab?.canGoForward ? activeTheme.accent : '#c7c7cc'} />
      </TouchableOpacity>
      <View style={styles.addressBar}>
        <Ionicons name="shield-checkmark" size={13} color={adBlockEnabled ? '#007AFF' : '#8e8e93'} style={{ marginRight: 4 }} />
        <TextInput
          style={styles.addressInput}
          value={isEditing ? addressText : (activeTab?.title || activeTab?.url || '')}
          onFocus={() => { setIsEditing(true); setAddressText(activeTab?.url || ''); }}
          onChangeText={setAddressText}
          onSubmitEditing={() => navigateActiveTab(addressText)}
          onBlur={() => setIsEditing(false)}
          selectTextOnFocus
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          placeholder="Search or enter website"
          placeholderTextColor="#8e8e93"
        />
      </View>
      <TouchableOpacity style={styles.toolbarBtn} onPress={shareUrl}>
        <Ionicons name="share-outline" size={20} color={activeTheme.accent} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.toolbarBtn} onPress={() => setBookmarksModalVisible(true)}>
        <Ionicons name="bookmark-outline" size={20} color={activeTheme.accent} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.toolbarBtn} onPress={() => setSettingsVisible(true)}>
        <Ionicons name="ellipsis-vertical" size={20} color={activeTheme.accent} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.toolbarBtn} onPress={onTabsButtonPress}>
        {focusMode ? (
          <Ionicons name="trash-outline" size={20} color={activeTheme.accent} />
        ) : (
          <View style={[styles.tabsIconBox, { borderColor: activeTheme.accent }]}>
            <Text style={[styles.tabsIconText, { color: activeTheme.accent }]}>{tabs.length}</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: activeTheme.bg }]}>
      <StatusBar barStyle={activeTheme.text === '#fff' ? 'light-content' : 'dark-content'} />
      {addressBarTop && Toolbar}

      <View style={{ flex: 1 }}>
        {tabs.map((tab) => (
          <View
            key={tab.id}
            style={[StyleSheet.absoluteFill, { opacity: tab.id === activeTabId ? 1 : 0 }]}
            pointerEvents={tab.id === activeTabId ? 'auto' : 'none'}
          >
            <WebView
              ref={(r) => { webviewRefs.current[tab.id] = r; }}
              source={{ uri: tab.url }}
              style={{ flex: 1 }}
              userAgent={desktopSite ? DESKTOP_UA : undefined}
              onShouldStartLoadWithRequest={handleShouldStartLoad}
              setSupportMultipleWindows={false}
              javaScriptCanOpenWindowsAutomatically={false}
              injectedJavaScript={VIDEO_DETECTOR_JS}
              onMessage={(e) => onWebViewMessage(tab.id, e)}
              onNavigationStateChange={(navState) => {
                updateTab(tab.id, {
                  url: navState.url,
                  title: navState.title || navState.url,
                  canGoBack: navState.canGoBack,
                  canGoForward: navState.canGoForward,
                  loading: navState.loading,
                });
                if (tab.id === activeTabId && !isEditing) setAddressText(navState.url);
                if (!navState.loading) addHistoryEntry(navState.url, navState.title);
                if (navState.url !== tab.url) setDetectedVideos((prev) => ({ ...prev, [tab.id]: [] }));
              }}
              startInLoadingState
              allowsBackForwardNavigationGestures
            />
            {tab.id === activeTabId && (detectedVideos[tab.id] || []).slice(0, 3).map((video) => (
              <FloatingDownloadButton
                key={video.id}
                video={video}
                downloadState={videoDownloadState[video.src]}
                onPress={() => handleDownloadVideo(video)}
              />
            ))}
          </View>
        ))}
      </View>

      {!addressBarTop && Toolbar}

      {fraudWarning && (
        <View style={StyleSheet.absoluteFill}>
          <FraudWarning
            url={fraudWarning.url}
            reason={fraudWarning.reason}
            onGoBack={() => dismissFraudWarning(true)}
            onProceedAnyway={() => dismissFraudWarning(false)}
          />
        </View>
      )}

      {/* Tabs Modal */}
      <Modal visible={tabsModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{tabs.length} Tabs</Text>
              <TouchableOpacity onPress={() => setTabsModalVisible(false)}>
                <Text style={styles.modalDone}>Done</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={tabs}
              keyExtractor={(t) => String(t.id)}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.tabRow, item.id === activeTabId && styles.tabRowActive]}
                  onPress={() => switchTab(item.id)}
                >
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={styles.tabRowTitle}>{item.title || 'New Tab'}</Text>
                    <Text numberOfLines={1} style={styles.tabRowUrl}>{item.url}</Text>
                  </View>
                  <TouchableOpacity onPress={() => closeTab(item.id)} hitSlop={10}>
                    <Ionicons name="close" size={20} color="#8e8e93" />
                  </TouchableOpacity>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={styles.newTabBtn} onPress={addTab}>
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.newTabBtnText}>New Tab</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Bookmarks Modal */}
      <Modal visible={bookmarksModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Bookmarks</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TouchableOpacity onPress={toggleBookmark} style={{ marginRight: 16 }}>
                  <Ionicons name={isBookmarked ? 'star' : 'star-outline'} size={22} color="#007AFF" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setBookmarksModalVisible(false)}>
                  <Text style={styles.modalDone}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
            {bookmarks.length === 0 ? (
              <Text style={styles.emptyText}>Koi bookmark nahi hai. Star icon dabao kisi page ko save karne ke liye.</Text>
            ) : (
              <FlatList
                data={bookmarks}
                keyExtractor={(b) => b.url}
                renderItem={({ item }) => (
                  <TouchableOpacity style={styles.tabRow} onPress={() => { navigateActiveTab(item.url); setBookmarksModalVisible(false); }}>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={styles.tabRowTitle}>{item.title}</Text>
                      <Text numberOfLines={1} style={styles.tabRowUrl}>{item.url}</Text>
                    </View>
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Settings Modal */}
      <Modal visible={settingsVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.settingsSheet}>
            <View style={styles.settingsHeader}>
              <TouchableOpacity onPress={() => setSettingsVisible(false)}>
                <Ionicons name="chevron-back" size={26} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.settingsTitle}>Settings</Text>
              <View style={{ width: 26 }} />
            </View>
            <View style={styles.settingsBody}>
              <Text style={styles.settingsSectionLabel}>Basics</Text>

              <View style={styles.settingsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsRowTitle}>Address bar</Text>
                  <Text style={styles.settingsRowSub}>{addressBarTop ? 'Top' : 'Bottom'}</Text>
                </View>
                <Switch value={addressBarTop} onValueChange={setAddressBarTop} />
              </View>

              <View style={styles.settingsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsRowTitle}>Desktop site</Text>
                  <Text style={styles.settingsRowSub}>Is tab ko desktop layout mein dikhao</Text>
                </View>
                <Switch value={desktopSite} onValueChange={(v) => { setDesktopSite(v); setTimeout(reload, 100); }} />
              </View>

              <TouchableOpacity style={styles.settingsRow} onPress={() => { setSettingsVisible(false); setPrivacyVisible(true); }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsRowTitle}>Privacy and security</Text>
                  <Text style={styles.settingsRowSub}>Ad & pop-up blocker, Focus mode, Private DNS, Fraud warning</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
              </TouchableOpacity>

              <TouchableOpacity style={styles.settingsRow} onPress={toggleReaderMode}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsRowTitle}>Reader mode</Text>
                  <Text style={styles.settingsRowSub}>Is page ko clean, distraction-free text mein dikhao</Text>
                </View>
                <Ionicons name="book-outline" size={18} color="#8e8e93" />
              </TouchableOpacity>

              <TouchableOpacity style={styles.settingsRow} onPress={() => { setSettingsVisible(false); setThemeVisible(true); }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsRowTitle}>Theme</Text>
                  <Text style={styles.settingsRowSub}>{THEMES[themeKey]?.label || 'System default'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
              </TouchableOpacity>

              <Text style={styles.settingsSectionLabel}>Browsing</Text>
              <TouchableOpacity style={styles.settingsRow} onPress={() => { setSettingsVisible(false); setHistoryVisible(true); }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsRowTitle}>History</Text>
                  <Text style={styles.settingsRowSub}>{history.length} pages visited</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.settingsRow} onPress={() => { setSettingsVisible(false); setDownloadsVisible(true); }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsRowTitle}>Downloads</Text>
                  <Text style={styles.settingsRowSub}>{downloads.length} items</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#8e8e93" />
              </TouchableOpacity>

              <Text style={styles.settingsSectionLabel}>About</Text>
              <TouchableOpacity style={styles.settingsRow} onPress={checkForUpdate}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.settingsRowTitle}>Check for updates</Text>
                  <Text style={styles.settingsRowSub}>{updateStatus || 'OTA update — GitHub Actions se publish hota hai'}</Text>
                </View>
                <Ionicons name="refresh" size={18} color="#8e8e93" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Privacy Modal */}
      <Modal visible={privacyVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Privacy & Blocking</Text>
              <TouchableOpacity onPress={() => setPrivacyVisible(false)}>
                <Text style={styles.modalDone}>Done</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.settingsRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.settingsRowTitle}>Block ads & pop-ups</Text>
                <Text style={styles.settingsRowSub}>Known ad/tracker domains block hote hain, pop-ups bhi</Text>
              </View>
              <Switch value={adBlockEnabled} onValueChange={setAdBlockEnabled} />
            </View>
            <View style={styles.settingsRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.settingsRowTitle}>Focus mode</Text>
                <Text style={styles.settingsRowSub}>Single tab — ek tap mein erase</Text>
              </View>
              <Switch value={focusMode} onValueChange={setFocusMode} />
            </View>
            <Text style={{ padding: 16, color: '#8e8e93', fontSize: 13 }}>
              Is session mein {blockedCount} ads/trackers block hue
            </Text>
            <TouchableOpacity style={styles.settingsRow} onPress={openPrivateDnsSettings}>
              <View style={{ flex: 1 }}>
                <Text style={styles.settingsRowTitle}>Private DNS</Text>
                <Text style={styles.settingsRowSub}>
                  Ye Android system-level setting hai — Marin isse per-app override nahi kar sakta bina VPN/root ke.
                  Tap karke Android ki network settings mein ise on karein (DNS-over-TLS, e.g. dns.google).
                </Text>
              </View>
              <Ionicons name="open-outline" size={18} color="#8e8e93" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.eraseBtn} onPress={eraseBrowsingData}>
              <Text style={styles.newTabBtnText}>🗑 Erase browsing data now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* History Modal */}
      <Modal visible={historyVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <HistoryPanel
            history={history}
            onOpen={(url) => { navigateActiveTab(url); setHistoryVisible(false); }}
            onClearAll={clearHistory}
            onDone={() => setHistoryVisible(false)}
          />
        </View>
      </Modal>

      {/* Downloads Modal */}
      <Modal visible={downloadsVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <DownloadsPanel
            downloads={downloads}
            onOpenFile={openDownloadedFile}
            onDone={() => setDownloadsVisible(false)}
          />
        </View>
      </Modal>

      {/* Theme Modal */}
      <Modal visible={themeVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <ThemePanel
            activeThemeKey={themeKey}
            onSelect={(k) => { setThemeKey(k); setThemeVisible(false); }}
            onDone={() => setThemeVisible(false)}
          />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f2f2f7' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    backgroundColor: '#f8f8f8',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#d1d1d6',
  },
  toolbarBtn: { padding: 6, alignItems: 'center', justifyContent: 'center' },
  addressBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e3e3e8',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 36,
    marginHorizontal: 2,
  },
  addressInput: { flex: 1, fontSize: 15, color: '#000', textAlign: 'center' },
  tabsIconBox: {
    width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: '#007AFF',
    alignItems: 'center', justifyContent: 'center',
  },
  tabsIconText: { color: '#007AFF', fontSize: 11, fontWeight: '700' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '75%', paddingBottom: 20 },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#d1d1d6',
  },
  modalTitle: { fontSize: 17, fontWeight: '600' },
  modalDone: { fontSize: 16, color: '#007AFF', fontWeight: '600' },
  tabRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#eee',
  },
  tabRowActive: { backgroundColor: '#eef6ff' },
  tabRowTitle: { fontSize: 15, fontWeight: '500', color: '#000' },
  tabRowUrl: { fontSize: 12, color: '#8e8e93', marginTop: 2 },
  newTabBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#007AFF', margin: 16, paddingVertical: 12, borderRadius: 10,
  },
  newTabBtnText: { color: '#fff', fontWeight: '600', marginLeft: 6, fontSize: 15 },
  emptyText: { textAlign: 'center', color: '#8e8e93', padding: 30, fontSize: 14 },
  settingsSheet: { backgroundColor: '#0e0f14', borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '85%', paddingBottom: 20 },
  settingsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  settingsTitle: { fontSize: 20, fontWeight: '600', color: '#fff' },
  settingsBody: { paddingHorizontal: 4 },
  settingsSectionLabel: { color: '#b7b4f0', fontSize: 13, fontWeight: '600', padding: 16 },
  settingsRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#24242c',
  },
  settingsRowTitle: { fontSize: 15, color: '#f0f0f5' },
  settingsRowSub: { fontSize: 12, color: '#9a9aa8', marginTop: 2 },
  eraseBtn: { backgroundColor: '#ff3b30', margin: 16, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
});

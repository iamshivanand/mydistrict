import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Location from "expo-location";
import { WebView } from "react-native-webview";

export interface SelectedLocation {
  lat: number;
  lng: number;
  addressText: string;
}

interface Props {
  visible: boolean;
  initialLocation?: SelectedLocation | null;
  onClose: () => void;
  onConfirm: (loc: SelectedLocation) => void;
}

// Default center: Bareilly, Uttar Pradesh
const DEFAULT_LAT = 28.367;
const DEFAULT_LNG = 79.4304;

export function LocationPickerModal({ visible, initialLocation, onClose, onConfirm }: Props) {
  const [lat, setLat] = useState<number>(initialLocation?.lat ?? DEFAULT_LAT);
  const [lng, setLng] = useState<number>(initialLocation?.lng ?? DEFAULT_LNG);
  const [addressText, setAddressText] = useState<string>(initialLocation?.addressText ?? "");
  const [locating, setLocating] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    if (visible && initialLocation) {
      setLat(initialLocation.lat);
      setLng(initialLocation.lng);
      setAddressText(initialLocation.addressText);
      setStatusMsg("");
    }
  }, [visible, initialLocation]);

  async function reverseGeocode(targetLat: number, targetLng: number) {
    try {
      const places = await Location.reverseGeocodeAsync({ latitude: targetLat, longitude: targetLng });
      if (places && places.length > 0) {
        const p = places[0];
        const parts = [p.name, p.street, p.district, p.city, p.region, p.postalCode].filter(Boolean);
        if (parts.length > 0) {
          setAddressText(parts.join(", "));
          return;
        }
      }
    } catch {
      // Fallback to OpenStreetMap Nominatim if native geocoder is unavailable
    }
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${targetLat}&lon=${targetLng}`,
        { headers: { "User-Agent": "MyDistrictApp/1.0" } }
      );
      if (res.ok) {
        const json = (await res.json()) as { display_name?: string };
        if (json.display_name) setAddressText(json.display_name);
      }
    } catch {
      // keep existing or coordinate text
    }
  }

  async function useCurrentLocation() {
    setLocating(true);
    setStatusMsg("");
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setStatusMsg("Location permission denied. Tap anywhere on the map to drop a pin.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const nextLat = Number(pos.coords.latitude.toFixed(6));
      const nextLng = Number(pos.coords.longitude.toFixed(6));
      setLat(nextLat);
      setLng(nextLng);
      await reverseGeocode(nextLat, nextLng);
      setStatusMsg("Current GPS location pinned.");
    } catch {
      setStatusMsg("Could not read GPS. Tap on the map to pin your exact spot.");
    } finally {
      setLocating(false);
    }
  }

  const mapHtml = useMemo(
    () => `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var startLat = ${lat};
    var startLng = ${lng};
    var map = L.map('map').setView([startLat, startLng], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);
    var marker = L.marker([startLat, startLng], { draggable: true }).addTo(map);
    function emit(la, ln) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ lat: la, lng: ln }));
      }
    }
    map.on('click', function(e) {
      marker.setLatLng(e.latlng);
      emit(e.latlng.lat, e.latlng.lng);
    });
    marker.on('dragend', function() {
      var p = marker.getLatLng();
      emit(p.lat, p.lng);
    });
  </script>
</body>
</html>`,
    [lat, lng]
  );

  function handleConfirm() {
    const cleanAddr =
      addressText.trim() || `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
    onConfirm({ lat, lng, addressText: cleanAddr });
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Choose Service Location</Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.closeBtn}>✕ Close</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.gpsBar}>
          <TouchableOpacity
            style={styles.gpsBtn}
            onPress={() => void useCurrentLocation()}
            disabled={locating}
          >
            {locating ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.gpsBtnText}>📍 Use Current GPS Location</Text>
            )}
          </TouchableOpacity>
          <Text style={styles.hint}>Or tap / drag the pin on the map</Text>
        </View>

        {statusMsg ? <Text style={styles.status}>{statusMsg}</Text> : null}

        <View style={styles.mapWrap}>
          <WebView
            originWhitelist={["*"]}
            source={{ html: mapHtml }}
            onMessage={(ev) => {
              try {
                const msg = JSON.parse(ev.nativeEvent.data) as { lat?: number; lng?: number };
                if (typeof msg.lat === "number" && typeof msg.lng === "number") {
                  const nextLat = Number(msg.lat.toFixed(6));
                  const nextLng = Number(msg.lng.toFixed(6));
                  setLat(nextLat);
                  setLng(nextLng);
                  void reverseGeocode(nextLat, nextLng);
                }
              } catch {
                // ignore malformed message
              }
            }}
          />
        </View>

        <View style={styles.footer}>
          <Text style={styles.coords}>
            Pin: {lat.toFixed(5)}, {lng.toFixed(5)}
          </Text>
          <TextInput
            style={styles.input}
            value={addressText}
            onChangeText={setAddressText}
            placeholder="House / Street / Landmark"
            multiline
          />
          <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm}>
            <Text style={styles.confirmBtnText}>✓ Confirm Location for Provider</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f8fafc" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  headerTitle: { fontSize: 17, fontWeight: "800", color: "#0f172a" },
  closeBtn: { fontSize: 14, fontWeight: "700", color: "#2563eb" },
  gpsBar: { padding: 12, gap: 6, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#e2e8f0" },
  gpsBtn: {
    backgroundColor: "#2563eb",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  gpsBtnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  hint: { fontSize: 12, color: "#64748b", textAlign: "center" },
  status: {
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 12.5,
    fontWeight: "600",
  },
  mapWrap: { flex: 1, minHeight: 240, backgroundColor: "#e2e8f0" },
  footer: {
    backgroundColor: "#fff",
    padding: 14,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  coords: { fontSize: 12, fontWeight: "700", color: "#475569" },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    padding: 10,
    backgroundColor: "#f8fafc",
    minHeight: 46,
    fontSize: 13.5,
  },
  confirmBtn: {
    backgroundColor: "#16a34a",
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  confirmBtnText: { color: "#fff", fontWeight: "800", fontSize: 14.5 },
});

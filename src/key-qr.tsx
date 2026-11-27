import React, { useRef } from "react";
import { StyleSheet, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import QRCode from "qrcode";
import Svg, { Path } from "react-native-svg";
import { Button, Hint, color, radius } from "./ui";

export function KeyQr({ value }: { value: string }) {
  const { size, data } = QRCode.create(value, {
    errorCorrectionLevel: "M",
  }).modules;
  let d = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (data[y * size + x]) d += `M${x} ${y}h1v1h-1z`;
  // Quiet zone of 4 modules so phone cameras lock on.
  return (
    <View style={qr.frame} accessibilityLabel="열쇠 QR 코드">
      <Svg width={220} height={220} viewBox={`-4 -4 ${size + 8} ${size + 8}`}>
        <Path d={d} fill={color.ink} />
      </Svg>
    </View>
  );
}

export function KeyScanner({ onScan }: { onScan: (key: string) => void }) {
  const [permission, ask] = useCameraPermissions();
  const done = useRef(false);
  if (!permission) return null;
  if (!permission.granted)
    return (
      <View style={{ gap: 8 }}>
        <Hint>열쇠 QR을 찍으려면 카메라를 허용해 주세요.</Hint>
        <Button secondary title="카메라 허용하기" onPress={() => void ask()} />
      </View>
    );
  return (
    <CameraView
      style={qr.camera}
      barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
      onBarcodeScanned={({ data }) => {
        if (done.current) return;
        done.current = true;
        onScan(data);
      }}
    />
  );
}

const qr = StyleSheet.create({
  frame: {
    alignSelf: "center",
    backgroundColor: color.paper,
    borderRadius: radius.photo,
    borderWidth: 1,
    borderColor: color.line,
  },
  camera: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: radius.photo,
    overflow: "hidden",
  },
});

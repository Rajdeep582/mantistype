import sharp from "sharp";
for (const size of [192, 512]) {
  const padding = size / 8;
  await sharp("public/mark.svg", { density: 800 })
    .resize(size - 2 * padding)
    .extend({ top: padding, left: padding, right: padding, bottom: padding, background: "#111114" })
    .flatten({ background: "#111114" })
    .png()
    .toFile("public/icon-" + size + ".png");
}

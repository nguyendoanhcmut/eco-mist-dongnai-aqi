export const HCM_GREEN_OVERLAY_BOUNDS = {
  minLng: 106.35,
  maxLng: 107.05,
  minLat: 10.35,
  maxLat: 11.2,
};

function polygon(id, name, district, region, coordinates) {
  return {
    type: 'Feature',
    properties: {
      id,
      name,
      district,
      region,
      kind: 'area',
    },
    geometry: {
      type: 'Polygon',
      coordinates: [coordinates],
    },
  };
}

function corridor(id, name, district, region, coordinates) {
  return {
    type: 'Feature',
    properties: {
      id,
      name,
      district,
      region,
      kind: 'corridor',
    },
    geometry: {
      type: 'LineString',
      coordinates,
    },
  };
}

export const HCM_GREEN_OVERLAY = {
  type: 'FeatureCollection',
  features: [
    polygon('tao-dan-park-canopy', 'Công viên Tao Đàn', 'Quận 1', 'central', [
      [106.6904, 10.7739],
      [106.6938, 10.7737],
      [106.6942, 10.7772],
      [106.6907, 10.7780],
      [106.6904, 10.7739],
    ]),
    polygon('reunification-palace-gardens', 'Mảng xanh Dinh Độc Lập', 'Quận 1', 'central', [
      [106.6938, 10.7766],
      [106.6986, 10.7765],
      [106.6990, 10.7804],
      [106.6942, 10.7808],
      [106.6938, 10.7766],
    ]),
    polygon('le-van-tam-park-canopy', 'Công viên Lê Văn Tám', 'Quận 1', 'central', [
      [106.6900, 10.7855],
      [106.6945, 10.7852],
      [106.6950, 10.7893],
      [106.6902, 10.7899],
      [106.6900, 10.7855],
    ]),
    polygon('gia-dinh-park-canopy', 'Công viên Gia Định', 'Gò Vấp', 'north-airport', [
      [106.6687, 10.8087],
      [106.6768, 10.8084],
      [106.6776, 10.8149],
      [106.6701, 10.8174],
      [106.6687, 10.8087],
    ]),
    polygon('hoang-van-thu-park-canopy', 'Công viên Hoàng Văn Thụ', 'Tân Bình', 'north-airport', [
      [106.6579, 10.7965],
      [106.6638, 10.7960],
      [106.6654, 10.8018],
      [106.6592, 10.8032],
      [106.6579, 10.7965],
    ]),
    polygon('vinhomes-central-park-riverfront', 'Công viên ven sông Bình Thạnh', 'Bình Thạnh', 'east-river', [
      [106.7187, 10.7862],
      [106.7254, 10.7850],
      [106.7278, 10.7908],
      [106.7217, 10.7932],
      [106.7187, 10.7862],
    ]),
    polygon('thao-dien-river-gardens', 'Vườn ven sông Thảo Điền', 'Thủ Đức', 'east-river', [
      [106.7333, 10.8014],
      [106.7426, 10.8008],
      [106.7440, 10.8077],
      [106.7351, 10.8101],
      [106.7333, 10.8014],
    ]),
    polygon('sala-eco-park', 'Mảng xanh Sala', 'Thủ Đức', 'east-river', [
      [106.7196, 10.7640],
      [106.7271, 10.7633],
      [106.7290, 10.7699],
      [106.7213, 10.7721],
      [106.7196, 10.7640],
    ]),
    polygon('crescent-lake-park', 'Công viên Hồ Bán Nguyệt', 'Quận 7', 'south', [
      [106.7097, 10.7257],
      [106.7179, 10.7250],
      [106.7194, 10.7311],
      [106.7112, 10.7337],
      [106.7097, 10.7257],
    ]),
    polygon('phu-my-hung-green-spine', 'Trục xanh Phú Mỹ Hưng', 'Quận 7', 'south', [
      [106.7049, 10.7198],
      [106.7189, 10.7202],
      [106.7191, 10.7250],
      [106.7052, 10.7245],
      [106.7049, 10.7198],
    ]),
    polygon('dam-sen-canopy', 'Công viên Đầm Sen', 'Quận 11', 'west-northwest', [
      [106.6366, 10.7634],
      [106.6460, 10.7624],
      [106.6485, 10.7699],
      [106.6392, 10.7730],
      [106.6366, 10.7634],
    ]),
    polygon('binh-chanh-green-buffer', 'Vành đai xanh Bình Chánh', 'Bình Chánh', 'outer', [
      [106.5665, 10.6517],
      [106.5890, 10.6505],
      [106.5944, 10.6660],
      [106.5712, 10.6722],
      [106.5665, 10.6517],
    ]),
    polygon('cu-chi-orchard-belt', 'Vành đai vườn Củ Chi', 'Củ Chi', 'outer', [
      [106.4676, 10.9484],
      [106.4928, 10.9469],
      [106.4971, 10.9682],
      [106.4710, 10.9735],
      [106.4676, 10.9484],
    ]),
    polygon('can-gio-mangrove-edge', 'Rìa xanh Cần Giờ', 'Cần Giờ', 'outer', [
      [106.8120, 10.4386],
      [106.8457, 10.4374],
      [106.8510, 10.4628],
      [106.8185, 10.4712],
      [106.8120, 10.4386],
    ]),
    corridor('le-duan-tree-corridor', 'Hành lang cây Lê Duẩn', 'Quận 1', 'central', [
      [106.6960, 10.7800],
      [106.6994, 10.7814],
      [106.7035, 10.7840],
      [106.7072, 10.7870],
    ]),
    corridor('pasteur-tree-corridor', 'Hàng cây Pasteur', 'Quận 3', 'central', [
      [106.6928, 10.7719],
      [106.6936, 10.7776],
      [106.6940, 10.7837],
      [106.6945, 10.7892],
    ]),
    corridor('nhieu-loc-canal-corridor', 'Hành lang kênh Nhiêu Lộc', 'Phú Nhuận', 'north-airport', [
      [106.6679, 10.7943],
      [106.6784, 10.7963],
      [106.6915, 10.7948],
      [106.7042, 10.7907],
    ]),
    corridor('kenh-te-river-corridor', 'Hành lang kênh Tẻ', 'Quận 4', 'south', [
      [106.6895, 10.7472],
      [106.7012, 10.7470],
      [106.7144, 10.7505],
      [106.7276, 10.7533],
    ]),
    corridor('nguyen-van-huong-canopy', 'Tán cây Nguyễn Văn Hưởng', 'Thủ Đức', 'east-river', [
      [106.7273, 10.8010],
      [106.7351, 10.8048],
      [106.7425, 10.8082],
      [106.7487, 10.8118],
    ]),
    corridor('vo-van-kiet-canal-corridor', 'Hành lang Võ Văn Kiệt', 'Quận 6', 'west-northwest', [
      [106.6255, 10.7494],
      [106.6457, 10.7517],
      [106.6688, 10.7568],
      [106.6911, 10.7619],
    ]),
  ],
};

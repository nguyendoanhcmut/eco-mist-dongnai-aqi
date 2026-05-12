export const PLACE_CATEGORIES = [
  { id: 'restaurant', label: 'Ăn', icon: '🍜', osm: 'restaurant' },
  { id: 'cafe', label: 'Cà phê', icon: '☕', osm: 'cafe' },
  { id: 'park', label: 'Công viên', icon: '🌳', osm: 'park' },
  { id: 'greenway', label: 'Đường xanh', icon: '🌿', osm: 'path' },
  { id: 'hotel', label: 'Nghỉ', icon: '🏨', osm: 'hotel' },
  { id: 'coworking', label: 'Coworking', icon: '💻', osm: 'coworking_space' },
  { id: 'mall', label: 'Mall', icon: '🏬', osm: 'mall' },
  { id: 'bar', label: 'Uống', icon: '🍺', osm: 'bar' }
];

export const HCM_PLACES = [
  { id: 'propaganda-saigon', name: 'Propaganda Vietnamese Bistro', type: 'restaurant', lat: 10.7831, lng: 106.6994, tags: ['món Việt', 'trung tâm', 'trong nhà'], description_vi: 'Quán món Việt gần Nhà thờ Đức Bà, hợp ăn trưa tránh nắng.' },
  { id: 'quan-bui-original', name: 'Quán Bụi Original', type: 'restaurant', lat: 10.7788, lng: 106.7046, tags: ['cơm Việt', 'đi nhóm'], description_vi: 'Món Việt dễ chọn, ngồi trong nhà ổn khi ngoài đường oi.' },
  { id: 'pizza-4ps-ben-thanh', name: 'Pizza 4P’s Bến Thành', type: 'restaurant', lat: 10.7727, lng: 106.6982, tags: ['pizza', 'đông'], description_vi: 'Điểm ăn quen ở trung tâm, nên đặt bàn trước giờ cao điểm.' },
  { id: 'nha-hang-ngon', name: 'Nhà hàng Ngon', type: 'restaurant', lat: 10.7803, lng: 106.6956, tags: ['món Việt', 'sân vườn'], description_vi: 'Nhiều món Việt, có mảng xanh nhưng trưa nắng vẫn nên ngồi mát.' },
  { id: 'secret-garden', name: 'Secret Garden Restaurant', type: 'restaurant', lat: 10.7754, lng: 106.7002, tags: ['rooftop', 'món Việt'], description_vi: 'Không gian cao tầng, hợp chiều mát hơn giữa trưa.' },
  { id: 'banh-mi-huynh-hoa', name: 'Bánh mì Huỳnh Hoa', type: 'restaurant', lat: 10.7716, lng: 106.6930, tags: ['bánh mì', 'mang đi'], description_vi: 'No nhanh, tiện nếu muốn tránh đứng lâu ngoài đường.' },
  { id: 'the-workshop', name: 'The Workshop Coffee', type: 'cafe', lat: 10.7750, lng: 106.7043, tags: ['specialty', 'làm việc'], description_vi: 'Cà phê specialty trong nhà, hợp trú nắng và làm việc.' },
  { id: 'l-usine-dong-khoi', name: 'L’Usine Đồng Khởi', type: 'cafe', lat: 10.7759, lng: 106.7034, tags: ['cafe', 'brunch'], description_vi: 'Dễ hẹn ở trung tâm, không gian mát và ổn định.' },
  { id: 'cong-ca-phe-dong-khoi', name: 'Cộng Cà Phê Đồng Khởi', type: 'cafe', lat: 10.7765, lng: 106.7045, tags: ['cà phê', 'trung tâm'], description_vi: 'Điểm gặp nhanh, tiện di chuyển quanh Quận 1.' },
  { id: 'shin-coffee', name: 'Shin Coffee', type: 'cafe', lat: 10.7754, lng: 106.7041, tags: ['specialty', 'yên'], description_vi: 'Cà phê gọn, hợp ngồi ngắn khi trời nóng.' },
  { id: 'padma-de-fleur', name: 'Padma de Fleur', type: 'cafe', lat: 10.7721, lng: 106.7009, tags: ['cafe', 'hoa'], description_vi: 'Không gian trong nhà nhiều hoa, hợp nghỉ giữa lịch đi bộ.' },
  { id: 'tao-dan-park', name: 'Công viên Tao Đàn', type: 'park', lat: 10.7757, lng: 106.6925, tags: ['cây xanh', 'đi bộ'], description_vi: 'Mảng xanh lớn ở Quận 1, nên đi sáng sớm hoặc chiều.' },
  { id: 'le-van-tam-park', name: 'Công viên Lê Văn Tám', type: 'park', lat: 10.7905, lng: 106.6931, tags: ['cây xanh', 'chạy bộ'], description_vi: 'Rộng và nhiều cây, hợp vận động nhẹ khi AQI ổn.' },
  { id: 'september-23-park', name: 'Công viên 23/9', type: 'park', lat: 10.7705, lng: 106.6912, tags: ['trung tâm', 'đi bộ'], description_vi: 'Gần Bến Thành và phố Tây, tiện nghỉ chân nhưng khá đông xe.' },
  { id: 'bach-dang-wharf-park', name: 'Công viên Bến Bạch Đằng', type: 'park', lat: 10.7738, lng: 106.7069, tags: ['sông', 'đi dạo'], description_vi: 'Gió sông dễ chịu hơn, đẹp nhất lúc chiều tối.' },
  { id: 'vinhomes-central-park', name: 'Công viên Vinhomes Central Park', type: 'park', lat: 10.7946, lng: 106.7219, tags: ['rộng', 'sông'], description_vi: 'Không gian rộng, hợp đi xa hơn trung tâm để thoáng hơn.' },
  { id: 'rex-hotel-saigon', name: 'Rex Hotel Saigon', type: 'hotel', lat: 10.7757, lng: 106.7017, tags: ['trung tâm', 'rooftop'], description_vi: 'Khách sạn trung tâm, tiện trú khi lịch dày quanh Quận 1.' },
  { id: 'hotel-majestic-saigon', name: 'Hotel Majestic Saigon', type: 'hotel', lat: 10.7736, lng: 106.7061, tags: ['ven sông', 'nghỉ'], description_vi: 'Gần sông Sài Gòn, hợp nghỉ và đi bộ chiều.' },
  { id: 'caravelle-saigon', name: 'Caravelle Saigon', type: 'hotel', lat: 10.7761, lng: 106.7034, tags: ['trung tâm', 'nghỉ'], description_vi: 'Vị trí sát Nhà hát Thành phố, vào trong tránh nóng rất tiện.' },
  { id: 'park-hyatt-saigon', name: 'Park Hyatt Saigon', type: 'hotel', lat: 10.7771, lng: 106.7036, tags: ['nghỉ', 'yên'], description_vi: 'Không gian trong nhà yên, hợp nghỉ giữa khu trung tâm đông xe.' },
  { id: 'the-reverie-saigon', name: 'The Reverie Saigon', type: 'hotel', lat: 10.7737, lng: 106.7049, tags: ['nghỉ', 'sang'], description_vi: 'Nằm trên Nguyễn Huệ, tiện đi bộ nếu trời không quá gắt.' },
  { id: 'chill-skybar', name: 'Chill Skybar', type: 'bar', lat: 10.7694, lng: 106.6958, tags: ['rooftop', 'đêm'], description_vi: 'View cao, nên đi tối khi nhiệt giảm.' },
  { id: 'saigon-saigon-rooftop', name: 'Saigon Saigon Rooftop Bar', type: 'bar', lat: 10.7760, lng: 106.7035, tags: ['rooftop', 'trung tâm'], description_vi: 'Rooftop kinh điển, hợp ngắm trung tâm về đêm.' },
  { id: 'layla-eatery-bar', name: 'Layla Eatery & Bar', type: 'bar', lat: 10.7751, lng: 106.7031, tags: ['cocktail', 'trong nhà'], description_vi: 'Không gian trong nhà, hợp khi ngoài trời nóng hoặc bụi.' },
  { id: 'broma-not-a-bar', name: 'Broma Not A Bar', type: 'bar', lat: 10.7757, lng: 106.7044, tags: ['rooftop', 'nhạc'], description_vi: 'Vibe vui ở Nguyễn Huệ, nên tránh giờ đường quá đông.' },
  { id: 'heart-of-darkness', name: 'Heart of Darkness Brewery', type: 'bar', lat: 10.7812, lng: 106.7046, tags: ['bia thủ công', 'trong nhà'], description_vi: 'Bia thủ công trong nhà, hợp đi nhóm nhỏ.' },
  { id: 'gia-dinh-park', name: 'Công viên Gia Định', type: 'park', lat: 10.8225, lng: 106.6783, tags: ['cây xanh', 'Gò Vấp', 'đi bộ'], description_vi: 'Mảng xanh lớn khu Gò Vấp, hợp đi bộ sáng sớm hoặc chiều mát.' },
  { id: 'hoang-van-thu-park', name: 'Công viên Hoàng Văn Thụ', type: 'park', lat: 10.8050, lng: 106.6610, tags: ['cây xanh', 'Tân Bình', 'gần sân bay'], description_vi: 'Công viên nhiều bóng cây ở Tân Bình, tiện nghỉ chân khi đi quanh sân bay.' },
  { id: 'thao-cam-vien', name: 'Thảo Cầm Viên', type: 'park', lat: 10.7873, lng: 106.7050, tags: ['cây xanh', 'Quận 1', 'gia đình'], description_vi: 'Không gian xanh lớn ở Quận 1, nhiều bóng mát nhưng vẫn nên tránh giữa trưa.' },
  { id: 'le-thi-rieng-park', name: 'Công viên Lê Thị Riêng', type: 'park', lat: 10.7724, lng: 106.6697, tags: ['cây xanh', 'Quận 10', 'đi bộ'], description_vi: 'Công viên nhiều cây ở Quận 10, hợp vận động nhẹ khi AQI ổn.' },
  { id: 'thu-thiem-riverside-park', name: 'Công viên bờ sông Thủ Thiêm', type: 'park', lat: 10.7820, lng: 106.7180, tags: ['ven sông', 'Thủ Đức', 'thoáng'], description_vi: 'Không gian ven sông thoáng gió, đẹp nhất lúc chiều tối.' },
  { id: 'pasteur-greenway', name: 'Đường Pasteur', type: 'greenway', lat: 10.7840, lng: 106.6940, tags: ['cây xanh', 'Quận 3', 'đi bộ'], description_vi: 'Hàng cây cổ thụ hai bên, mát kể cả trưa nắng.' },
  { id: 'pham-ngoc-thach-greenway', name: 'Đường Phạm Ngọc Thạch', type: 'greenway', lat: 10.7825, lng: 106.6942, tags: ['cây xanh', 'Quận 3', 'đi bộ'], description_vi: 'Đường rợp bóng cây, đi bộ dễ chịu.' },
  { id: 'le-duan-greenway', name: 'Đường Lê Duẩn', type: 'greenway', lat: 10.7810, lng: 106.6985, tags: ['cây xanh', 'Quận 1', 'đại lộ'], description_vi: 'Đại lộ rộng, nhiều cây xanh.' },
  { id: 'nguyen-binh-khiem-greenway', name: 'Đường Nguyễn Bỉnh Khiêm', type: 'greenway', lat: 10.7870, lng: 106.7042, tags: ['cây xanh', 'Quận 1', 'Thảo Cầm Viên'], description_vi: 'Sát Thảo Cầm Viên, rất nhiều bóng mát.' },
  { id: 'tran-quoc-thao-greenway', name: 'Đường Trần Quốc Thảo', type: 'greenway', lat: 10.7880, lng: 106.6900, tags: ['cây xanh', 'Quận 3', 'yên tĩnh'], description_vi: 'Yên tĩnh, cây lớn che kín.' },
  { id: 'dreamplex-coworking-q1', name: 'Dreamplex Coworking', type: 'coworking', lat: 10.7785, lng: 106.7010, tags: ['coworking', 'Quận 1', 'trong nhà'], description_vi: 'Không gian làm việc trong nhà, hợp trú nóng hoặc AQI xấu.' },
  { id: 'circo-coworking-q3', name: 'CirCO Coworking', type: 'coworking', lat: 10.7842, lng: 106.6897, tags: ['coworking', 'Quận 3', 'trong nhà'], description_vi: 'Coworking ở Quận 3, mát và ổn định khi cần tránh bụi ngoài đường.' },
  { id: 'takashimaya-saigon', name: 'Takashimaya', type: 'mall', lat: 10.7730, lng: 106.7005, tags: ['mall', 'Quận 1', 'trong nhà'], description_vi: 'Mall mát lạnh, hợp tránh nóng ngoài đường.' }
];

export function fallbackPlaces(type) {
  return HCM_PLACES.filter((place) => place.type === type);
}

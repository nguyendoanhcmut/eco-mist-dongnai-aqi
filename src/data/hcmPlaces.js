export const PLACE_CATEGORIES = [
  { id: 'restaurant', label: 'Ăn', icon: '🍜', osm: 'restaurant' },
  { id: 'cafe', label: 'Cà phê', icon: '☕', osm: 'cafe' },
  { id: 'park', label: 'Công viên', icon: '🌳', osm: 'park' },
  { id: 'greenway', label: 'Đường xanh', icon: '🌿', osm: 'path' },
  { id: 'hotel', label: 'Nghỉ', icon: '🏨', osm: 'hotel' },
  { id: 'coworking', label: 'Coworking', icon: '💻', osm: 'coworking_space' },
  { id: 'mall', label: 'Mall', icon: '🏬', osm: 'mall' },
  { id: 'bar', label: 'Uống', icon: '🍺', osm: 'bar' },
  { id: 'transit', label: 'Metro', icon: '🚇', osm: 'transit_station' },
  { id: 'university', label: 'Đại học', icon: '🎓', osm: 'university' }
];

function p(id, name, type, district, lat, lng, tags, description_vi, extra = {}) {
  return { id, name, type, district, lat, lng, tags, description_vi, ...extra };
}

export const HCM_PLACES = [
  p('propaganda-saigon', 'Propaganda Vietnamese Bistro', 'restaurant', 'Quận 1', 10.7831, 106.6994, ['món Việt', 'trong nhà', 'trung tâm'], 'Quán món Việt gần Nhà thờ Đức Bà, hợp ăn trưa tránh nắng và đi bộ ngắn từ lõi trung tâm.'),
  p('quan-bui-original', 'Quán Bụi Original', 'restaurant', 'Quận 3', 10.7839, 106.6907, ['cơm Việt', 'đi nhóm', 'máy lạnh'], 'Món Việt dễ chọn trong khu nhiều cây, phù hợp ghé ăn rồi đi tiếp qua các tuyến rợp bóng.'),
  p('com-tam-ba-ghien', 'Cơm tấm Ba Ghiền', 'restaurant', 'Phú Nhuận', 10.7992, 106.6737, ['cơm tấm', 'địa phương', 'đông khách'], 'Điểm ăn quen khu Phú Nhuận, nên ghé ngoài giờ cao điểm để đỡ nóng và đỡ kẹt xe.'),
  p('dim-tu-tac-crescent', 'Dim Tu Tac Crescent', 'restaurant', 'Quận 7', 10.7295, 106.7181, ['dimsum', 'ven hồ', 'trong nhà'], 'Nhà hàng mát trong khu Hồ Bán Nguyệt, dễ kết hợp đi dạo chiều ở Quận 7.'),
  p('cuc-gach-quan', 'Cục Gạch Quán', 'restaurant', 'Bình Thạnh', 10.7917, 106.7042, ['món Việt', 'sân vườn', 'yên'], 'Không gian nhà xưa có cây xanh, hợp bữa tối nhẹ khi muốn tránh các trục xe lớn.'),
  p('den-long-quan-5', 'Đèn Lồng Quán', 'restaurant', 'Quận 5', 10.7569, 106.6672, ['hoa việt', 'gia đình', 'trong nhà'], 'Điểm ăn trong khu Chợ Lớn, tiện nghỉ giữa hành trình phía tây trung tâm.'),
  p('bho-food-thu-duc', 'Bho Food Garden', 'restaurant', 'Thủ Đức', 10.8025, 106.7436, ['sân vườn', 'đông bắc', 'thoáng'], 'Quán có khoảng sân xanh ở phía đông, hợp chọn khi muốn ra khỏi lõi xe cộ Quận 1.'),
  p('vuon-cau-hoc-mon', 'Vườn Cau Hóc Môn', 'restaurant', 'Hóc Môn', 10.8871, 106.5928, ['sân vườn', 'ngoại thành', 'thoáng'], 'Nhà hàng sân vườn ngoại thành, phù hợp chuyến đi xa hơn khi cần không khí rộng và ít bê tông.'),

  p('the-workshop', 'The Workshop Coffee', 'cafe', 'Quận 1', 10.7750, 106.7043, ['specialty', 'làm việc', 'trong nhà'], 'Cà phê specialty trong nhà, hợp trú nắng và làm việc nhanh ở trung tâm.'),
  p('okkio-dinh-tien-hoang', 'Okkio Đinh Tiên Hoàng', 'cafe', 'Quận 3', 10.7868, 106.6960, ['specialty', 'cây xanh', 'yên'], 'Không gian nhỏ gần các đường nhiều bóng cây, hợp nghỉ chân sau khi đi bộ.'),
  p('bosgaurus-thao-dien', 'Bosgaurus Coffee Thảo Điền', 'cafe', 'Thủ Đức', 10.8063, 106.7339, ['specialty', 'ven sông', 'thoáng'], 'Cà phê phía đông thành phố, gần khu dân cư thoáng và dễ tránh giờ xe đông.'),
  p('cheese-coffee-tan-binh', 'Cheese Coffee Tân Bình', 'cafe', 'Tân Bình', 10.8024, 106.6536, ['cà phê', 'gần sân bay', 'máy lạnh'], 'Điểm nghỉ mát tiện cho khu sân bay, phù hợp chờ lịch bay hoặc tránh nắng trưa.'),
  p('oasis-cafe-go-vap', 'Oasis Cafe Gò Vấp', 'cafe', 'Gò Vấp', 10.8312, 106.6822, ['sân vườn', 'nước', 'gia đình'], 'Quán sân vườn có mặt nước, hợp đi xa hơn một chút để đổi không khí.'),
  p('thuc-coffee-phu-nhuan', 'Thức Coffee Phú Nhuận', 'cafe', 'Phú Nhuận', 10.7988, 106.6793, ['cà phê', 'mở muộn', 'trong nhà'], 'Điểm dừng gọn ở Phú Nhuận, tiện nếu cần trú nắng giữa các cuộc hẹn.'),
  p('nha-cafe-binh-tan', 'Nhà Cafe Bình Tân', 'cafe', 'Bình Tân', 10.7417, 106.6119, ['địa phương', 'trong nhà', 'yên'], 'Quán cà phê khu tây thành phố, hữu ích làm fallback khi Overpass không trả kết quả gần đó.'),
  p('cu-chi-garden-cafe', 'Củ Chi Garden Cafe', 'cafe', 'Củ Chi', 10.9734, 106.4935, ['ngoại thành', 'sân vườn', 'thoáng'], 'Cà phê sân vườn ở Củ Chi, hợp cho chuyến ra ngoại ô nhiều cây và ít cao ốc.'),

  p('tao-dan-park', 'Công viên Tao Đàn', 'park', 'Quận 1', 10.7757, 106.6925, ['cây xanh', 'đi bộ', 'trung tâm'], 'Mảng xanh lớn ở Quận 1, nên đi sáng sớm hoặc chiều để mát và đỡ bụi.'),
  p('le-van-tam-park', 'Công viên Lê Văn Tám', 'park', 'Quận 1', 10.7905, 106.6931, ['cây xanh', 'chạy bộ', 'rộng'], 'Công viên nhiều cây ở rìa trung tâm, hợp vận động nhẹ khi AQI ổn.'),
  p('gia-dinh-park', 'Công viên Gia Định', 'park', 'Gò Vấp', 10.8225, 106.6783, ['cây xanh', 'đi bộ', 'gần sân bay'], 'Mảng xanh lớn phía bắc, nhiều bóng cây và đường đi bộ dễ chịu.'),
  p('hoang-van-thu-park', 'Công viên Hoàng Văn Thụ', 'park', 'Tân Bình', 10.8050, 106.6610, ['cây xanh', 'gần sân bay', 'chạy bộ'], 'Công viên nhiều bóng cây ở Tân Bình, tiện nghỉ chân khi đi quanh sân bay.'),
  p('vinhomes-central-park', 'Công viên Vinhomes Central Park', 'park', 'Bình Thạnh', 10.7946, 106.7219, ['rộng', 'ven sông', 'gia đình'], 'Không gian rộng bên sông, hợp đi xa hơn trung tâm để thoáng hơn.'),
  p('le-thi-rieng-park', 'Công viên Lê Thị Riêng', 'park', 'Quận 10', 10.7724, 106.6697, ['cây xanh', 'đi bộ', 'gia đình'], 'Công viên nhiều cây ở Quận 10, là điểm fallback tốt cho khu tây trung tâm.'),
  p('thu-thiem-riverside-park', 'Công viên bờ sông Thủ Thiêm', 'park', 'Thủ Đức', 10.7820, 106.7180, ['ven sông', 'thoáng', 'hoàng hôn'], 'Không gian ven sông thoáng gió ở phía đông, đẹp nhất lúc chiều tối.'),
  p('phu-my-hung-crescent-park', 'Công viên Hồ Bán Nguyệt', 'park', 'Quận 7', 10.7282, 106.7189, ['ven hồ', 'đi dạo', 'thoáng'], 'Lối đi ven hồ rộng và ít ngột hơn trung tâm, hợp dạo tối ở khu nam.'),

  p('ga-metro-thao-dien', 'Ga Metro Thảo Điền', 'transit', 'Thủ Đức', 10.8012, 106.7406, ['metro', 'tuyến 1', 'thảo điền'], 'Ga metro phía đông thành phố, dùng làm điểm xuất phát demo mobile thay cho các giả định cố định cũ.', { important: true }),
  p('ga-metro-ba-son', 'Ga Metro Ba Son', 'transit', 'Quận 1', 10.7814, 106.7086, ['metro', 'tuyến 1', 'ven sông'], 'Ga metro gần Ba Son, hữu ích làm fallback transit khi tìm tuyến từ trung tâm sang phía đông.'),

  p('dh-bach-khoa-ly-thuong-kiet', 'ĐH Bách Khoa TP.HCM cơ sở Lý Thường Kiệt', 'university', 'Quận 10', 10.7724, 106.6578, ['đại học', 'hcmut', 'lý thường kiệt'], 'Điểm đến demo chính ở Quận 10, dùng để kiểm tra tuyến từ metro, GPS hoặc điểm xuất phát thủ công.', { important: true }),
  p('dh-khoa-hoc-tu-nhien-nguyen-van-cu', 'ĐH Khoa học Tự nhiên cơ sở Nguyễn Văn Cừ', 'university', 'Quận 5', 10.7627, 106.6824, ['đại học', 'nguyễn văn cừ', 'quận 5'], 'Cơ sở đại học ở phía tây trung tâm, giữ fallback giáo dục để tìm kiếm không bị lệch sang nhà hàng.'),

  p('pasteur-greenway', 'Đường Pasteur', 'greenway', 'Quận 3', 10.7840, 106.6940, ['cây xanh', 'đi bộ', 'trung tâm'], 'Hàng cây cổ thụ hai bên đường giúp tuyến đi bộ đỡ gắt hơn giữa trưa.'),
  p('pham-ngoc-thach-greenway', 'Đường Phạm Ngọc Thạch', 'greenway', 'Quận 3', 10.7825, 106.6942, ['cây xanh', 'đi bộ', 'nhà thờ'], 'Đường rợp bóng cây nối trung tâm với hồ Con Rùa, phù hợp tuyến ngắn mát hơn.'),
  p('le-duan-greenway', 'Đường Lê Duẩn', 'greenway', 'Quận 1', 10.7810, 106.6985, ['đại lộ', 'cây xanh', 'rộng'], 'Đại lộ rộng có nhiều tán cây, dễ kết nối Dinh Độc Lập và Thảo Cầm Viên.'),
  p('nguyen-binh-khiem-greenway', 'Đường Nguyễn Bỉnh Khiêm', 'greenway', 'Quận 1', 10.7870, 106.7042, ['cây xanh', 'thảo cầm viên', 'đi bộ'], 'Tuyến sát Thảo Cầm Viên, nhiều bóng mát hơn các đường thương mại lân cận.'),
  p('nhieu-loc-greenway', 'Bờ kênh Nhiêu Lộc', 'greenway', 'Phú Nhuận', 10.7968, 106.6850, ['ven kênh', 'đi bộ', 'thoáng'], 'Lối ven kênh có khoảng thoáng và cây xanh, hợp đi chiều khi gió nhẹ.'),
  p('kenh-te-greenway', 'Bờ kênh Tẻ', 'greenway', 'Quận 4', 10.7542, 106.7075, ['ven kênh', 'đi dạo', 'gió'], 'Tuyến ven kênh phía nam trung tâm, có gió và khoảng nhìn rộng hơn trong hẻm.'),
  p('nguyen-van-huong-greenway', 'Đường Nguyễn Văn Hưởng', 'greenway', 'Thủ Đức', 10.8088, 106.7350, ['thảo điền', 'cây xanh', 'yên'], 'Tuyến Thảo Điền nhiều cây và nhịp xe chậm, hợp di chuyển mát ở phía đông.'),
  p('phu-my-hung-greenway', 'Trục xanh Phú Mỹ Hưng', 'greenway', 'Quận 7', 10.7299, 106.7148, ['cây xanh', 'ven hồ', 'đi bộ'], 'Trục đi bộ rộng quanh khu nam, dễ nối công viên và trung tâm thương mại bằng tuyến ít ngột.'),

  p('rex-hotel-saigon', 'Rex Hotel Saigon', 'hotel', 'Quận 1', 10.7757, 106.7017, ['trung tâm', 'rooftop', 'nghỉ'], 'Khách sạn trung tâm, tiện trú khi lịch dày quanh phố đi bộ và Nhà hát Thành phố.'),
  p('hotel-majestic-saigon', 'Hotel Majestic Saigon', 'hotel', 'Quận 1', 10.7736, 106.7061, ['ven sông', 'nghỉ', 'lịch sử'], 'Gần sông Sài Gòn, hợp nghỉ và đi bộ chiều khi nhiệt giảm.'),
  p('ibis-saigon-airport', 'Ibis Saigon Airport', 'hotel', 'Tân Bình', 10.8134, 106.6653, ['gần sân bay', 'nghỉ', 'rooftop'], 'Điểm nghỉ sát sân bay, hữu ích khi cần tránh di chuyển xuyên trung tâm giờ cao điểm.'),
  p('maison-de-camille', 'Maison De Camille', 'hotel', 'Bình Thạnh', 10.8058, 106.7079, ['boutique', 'yên', 'trong nhà'], 'Khách sạn boutique trong khu yên hơn, dễ nối sang Thảo Cầm Viên hoặc ven sông.'),
  p('la-vela-saigon', 'La Vela Saigon', 'hotel', 'Quận 3', 10.7871, 106.6832, ['hồ bơi', 'trong nhà', 'nghỉ'], 'Điểm nghỉ lớn ở Quận 3, tiện tránh nóng và vẫn gần các trục xanh trung tâm.'),
  p('oakwood-residence-saigon', 'Oakwood Residence Saigon', 'hotel', 'Quận 7', 10.7324, 106.7048, ['căn hộ', 'khu nam', 'nghỉ'], 'Lựa chọn nghỉ ở khu nam, gần mall và các tuyến đi bộ rộng hơn.'),
  p('liberty-central-saigon-citypoint', 'Liberty Central Citypoint', 'hotel', 'Quận 1', 10.7739, 106.7007, ['trung tâm', 'máy lạnh', 'nghỉ'], 'Vị trí dễ đi bộ tới ga metro và phố đi bộ, hợp trú mát giữa lịch dày.'),
  p('mia-saigon', 'Mia Saigon', 'hotel', 'Thủ Đức', 10.8162, 106.7422, ['ven sông', 'nghỉ', 'yên'], 'Khách sạn ven sông ở Thủ Đức, hợp khi muốn không gian thoáng và ít ồn hơn trung tâm.'),

  p('dreamplex-coworking-q1', 'Dreamplex Coworking', 'coworking', 'Quận 1', 10.7785, 106.7010, ['coworking', 'trong nhà', 'trung tâm'], 'Không gian làm việc trong nhà, hợp trú nóng hoặc AQI xấu ở lõi thành phố.'),
  p('circo-coworking-q3', 'CirCO Coworking Quận 3', 'coworking', 'Quận 3', 10.7842, 106.6897, ['coworking', 'máy lạnh', 'yên'], 'Coworking ở Quận 3, tiện đi từ các tuyến cây xanh trung tâm.'),
  p('the-hive-thao-dien', 'The Hive Thảo Điền', 'coworking', 'Thủ Đức', 10.8071, 106.7321, ['coworking', 'thảo điền', 'thoáng'], 'Không gian làm việc phía đông, phù hợp khi muốn tránh khu trung tâm đông xe.'),
  p('upgen-phu-nhuan', 'UPGen Phú Nhuận', 'coworking', 'Phú Nhuận', 10.8006, 106.6751, ['coworking', 'gần sân bay', 'trong nhà'], 'Điểm làm việc tiện giữa sân bay và trung tâm, tốt cho lịch họp ngắn.'),
  p('toong-vista-verde', 'Toong Vista Verde', 'coworking', 'Thủ Đức', 10.7746, 106.7591, ['coworking', 'khu đông', 'yên'], 'Không gian làm việc ở phía đông nam, có nhịp chậm hơn trung tâm.'),
  p('workyos-crescent', 'Workyos Crescent', 'coworking', 'Quận 7', 10.7302, 106.7186, ['coworking', 'ven hồ', 'trong nhà'], 'Coworking gần Hồ Bán Nguyệt, dễ kết hợp đi bộ mát sau giờ làm.'),
  p('circo-dong-du', 'CirCO Đồng Du', 'coworking', 'Quận 1', 10.7765, 106.7040, ['coworking', 'trung tâm', 'máy lạnh'], 'Điểm làm việc ngay trung tâm, là fallback ổn khi cần vào trong tránh nóng.'),
  p('space-x-tan-binh', 'SpaceX Tân Bình', 'coworking', 'Tân Bình', 10.8011, 106.6529, ['coworking', 'gần sân bay', 'trong nhà'], 'Không gian làm việc khu sân bay, tiện cho người cần di chuyển phía bắc thành phố.'),

  p('takashimaya-saigon', 'Takashimaya Saigon Centre', 'mall', 'Quận 1', 10.7730, 106.7005, ['mall', 'trong nhà', 'trung tâm'], 'Mall mát lạnh ở lõi trung tâm, hợp tránh nóng hoặc mưa bất chợt.'),
  p('vincom-center-dong-khoi', 'Vincom Center Đồng Khởi', 'mall', 'Quận 1', 10.7779, 106.7027, ['mall', 'trung tâm', 'máy lạnh'], 'Điểm trú mát tiện nối Nhà hát Thành phố và các tuyến đi bộ trung tâm.'),
  p('aeon-mall-tan-phu', 'AEON Mall Tân Phú', 'mall', 'Tân Phú', 10.8017, 106.6187, ['mall', 'khu tây', 'gia đình'], 'Mall lớn phía tây, hữu ích cho fallback khi người dùng ở xa trung tâm.'),
  p('crescent-mall', 'Crescent Mall', 'mall', 'Quận 7', 10.7291, 106.7180, ['mall', 'ven hồ', 'khu nam'], 'Mall cạnh Hồ Bán Nguyệt, dễ kết hợp tuyến đi bộ thoáng ở Quận 7.'),
  p('giga-mall-thu-duc', 'Giga Mall Thủ Đức', 'mall', 'Thủ Đức', 10.8267, 106.7213, ['mall', 'khu đông', 'trong nhà'], 'Trung tâm thương mại phía đông bắc, tiện tránh nóng và mưa trên trục Phạm Văn Đồng.'),
  p('van-hanh-mall', 'Vạn Hạnh Mall', 'mall', 'Quận 10', 10.7702, 106.6695, ['mall', 'khu tây trung tâm', 'trong nhà'], 'Mall lớn cạnh Công viên Lê Thị Riêng, dễ nối ăn uống và đi bộ mát.'),
  p('aeon-mall-binh-tan', 'AEON Mall Bình Tân', 'mall', 'Bình Tân', 10.7414, 106.6127, ['mall', 'khu tây', 'gia đình'], 'Điểm trong nhà rộng ở Bình Tân, giữ dữ liệu hữu ích khi Overpass bị chặn.'),
  p('vincom-plaza-quang-trung', 'Vincom Plaza Quang Trung', 'mall', 'Gò Vấp', 10.8285, 106.6718, ['mall', 'gò vấp', 'trong nhà'], 'Mall khu Gò Vấp, tiện nghỉ sau khi đi công viên Gia Định hoặc quanh sân bay.'),

  p('chill-skybar', 'Chill Skybar', 'bar', 'Quận 1', 10.7694, 106.6958, ['rooftop', 'đêm', 'trung tâm'], 'View cao, nên đi tối khi nhiệt giảm và tránh giờ tan tầm.'),
  p('broma-not-a-bar', 'Broma Not A Bar', 'bar', 'Quận 1', 10.7757, 106.7044, ['rooftop', 'nhạc', 'đêm'], 'Vibe vui ở Nguyễn Huệ, nên tránh giờ đường quá đông nếu đi bộ.'),
  p('heart-of-darkness', 'Heart of Darkness Brewery', 'bar', 'Quận 1', 10.7812, 106.7046, ['bia thủ công', 'trong nhà', 'đi nhóm'], 'Bia thủ công trong nhà, hợp đi nhóm nhỏ sau khi trời bớt nóng.'),
  p('social-club-saigon', 'Social Club Saigon', 'bar', 'Quận 3', 10.7830, 106.6928, ['rooftop', 'cocktail', 'trung tâm'], 'Rooftop Quận 3, thuận tiện nếu chọn tuyến qua các đường có cây.'),
  p('pasteur-street-q3', 'Pasteur Street Brewing Quận 3', 'bar', 'Quận 3', 10.7862, 106.6911, ['bia thủ công', 'trong nhà', 'đi nhóm'], 'Điểm uống trong nhà gần các trục xanh Pasteur và Trần Quốc Thảo.'),
  p('saigon-craft-thao-dien', 'Saigon Craft Thảo Điền', 'bar', 'Thủ Đức', 10.8058, 106.7319, ['bia thủ công', 'thảo điền', 'thoáng'], 'Quán bia khu Thảo Điền, hợp lịch tối phía đông với nhịp đường chậm hơn.'),
  p('rabbit-hole-phu-nhuan', 'Rabbit Hole Phú Nhuận', 'bar', 'Phú Nhuận', 10.7974, 106.6791, ['cocktail', 'trong nhà', 'yên'], 'Bar trong nhà ở Phú Nhuận, tiện nếu không muốn quay về trung tâm đông xe.'),
  p('boheme-bui-vien', 'Boheme Bùi Viện', 'bar', 'Quận 5', 10.7548, 106.6701, ['đêm', 'đông vui', 'trong nhà'], 'Điểm uống phía Chợ Lớn, dùng làm lựa chọn khi người dùng tìm chỗ tối ở khu tây trung tâm.')
];

export function fallbackPlaces(type) {
  return HCM_PLACES.filter((place) => place.type === type);
}

export const DAILY_QUOTES = [
  'Sài Gòn nắng vậy đó, đi đường có bóng cây kẻo tới nơi thành cá khô ông ơi.',
  'Muốn đi chơi vui thì đừng để đoạn đường hành mình trước, nghe hơi hiển nhiên mà nhiều người vẫn quên.',
  'Cà phê ngon hơn hẳn khi tới quán không phải thở như vừa leo núi ở Quận 1.',
  'Trưa nắng mà đòi đi bộ xa thì gan đó, nhưng Map Mát vẫn cứu được một tuyến đỡ cháy hơn.',
  'Sài Gòn rộng thiệt, nhưng chọn đúng đường thì bớt cảm giác bị thành phố nướng chín.',
  'Nếu phân vân, cứ chọn chỗ có máy lạnh hoặc bóng cây trước, não mát rồi tính tiếp.',
  'Đi chậm hơn vài phút mà người còn tỉnh táo thì đáng, khỏi cosplay khô mực.',
  'Gió sông, hàng cây, quán quen: combo nhỏ mà cứu mood khá mạnh đó nha.',
  'Đường Nguyễn Huệ đẹp thì đẹp, nhưng giờ nắng gắt là nắng phang không thương tiếc đâu ông bạn.',
  'Lại cafe à, tuần này mấy ly rồi đó ông ơi, thôi chọn quán mát mát cho đỡ tội tim.',
  'Chiều Sài Gòn mà né được đoạn kẹt xe là tâm trạng tự nhiên văn minh hơn hẳn.',
  'Không cần đi xa, chỉ cần đi đúng lúc và đúng đường là đã thấy mình biết sống hơn chút.',
  'Hôm nay để Map Mát lo đường, bạn lo chọn mood, đừng chọn nắng 12h là được.',
  'Một đoạn đường có hàng cây đôi khi cứu cả buổi hẹn, nghe sến nhưng đúng.',
  'Đi indoor không phải yếu đuối, đó là chiến thuật sinh tồn mùa Sài Gòn nóng.',
  'Nếu trời oi, chọn nơi mát trước đã, đừng để chuyến đi thành bài kiểm tra sức bền.',
  'Sài Gòn có nhiều góc dễ thương, chỉ là phải né vài đoạn làm người ta hơi quạo.',
  'Đường nhanh là tốt, đường mát mới giúp tới nơi còn muốn nói chuyện tử tế.',
  'Một quán ngon cộng thêm tuyến ít hành xác là đủ làm hôm nay ổn áp hơn rồi.',
  'Đi chơi không cần vội, nhất là khi ngoài đường đang bật chế độ lò nướng.'
];

export function getTodayQuote(date = new Date()) {
  const key = `${date.getFullYear()}-${date.getMonth()+1}-${date.getDate()}`;
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return DAILY_QUOTES[hash % DAILY_QUOTES.length];
}

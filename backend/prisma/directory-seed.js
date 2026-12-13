const doctors = [
  {
    id: 'demo-doctor-maternal', photoUrl: '/images/example-maternal.webp', displayOrder: 1,
    nameEn: 'Dr. X', nameAm: 'ዶ/ር ኤክስ',
    roleEn: 'Obstetrician & Gynecologist', roleAm: 'የጽንስና ማህፀን ሐኪም',
    specialtyEn: 'Pregnancy & maternal care', specialtyAm: 'የእርግዝናና የእናቶች እንክብካቤ',
    bioEn: 'Focuses on antenatal follow-up, birth planning, and the transition to postnatal care. Consultations make time to discuss your questions and care preferences.',
    bioAm: 'በቅድመ ወሊድ ክትትል፣ በወሊድ ዝግጅት እና በድኅረ ወሊድ እንክብካቤ ላይ ያተኩራሉ። በምክክር ወቅት ስለ ጥያቄዎችዎና ምርጫዎችዎ ለመነጋገር ጊዜ ይሰጣሉ።'
  },
  {
    id: 'demo-doctor-pediatric', photoUrl: '/images/example-pediatric.webp', displayOrder: 2,
    nameEn: 'Dr. Y', nameAm: 'ዶ/ር ዋይ',
    roleEn: 'Pediatrician', roleAm: 'የሕፃናት ሐኪም',
    specialtyEn: 'Newborn & child health', specialtyAm: 'የአራሶችና የሕፃናት ጤና',
    bioEn: 'Supports families with well-baby visits, growth and developmental reviews, and questions about routine childhood immunizations.',
    bioAm: 'በሕፃናት መደበኛ ምርመራ፣ በዕድገት ክትትል እና በመደበኛ የሕፃናት ክትባት ጥያቄዎች ላይ ቤተሰቦችን ይደግፋሉ።'
  },
  {
    id: 'demo-doctor-family', photoUrl: '/images/example-midwife.webp', displayOrder: 3,
    nameEn: 'Z', nameAm: 'ዜድ',
    roleEn: 'Midwife', roleAm: 'አዋላጅ ባለሙያ',
    specialtyEn: 'Postnatal & family support', specialtyAm: 'የድኅረ ወሊድና የቤተሰብ ድጋፍ',
    bioEn: 'Helps families prepare for birth and adjust after delivery, with practical support around newborn care and feeding.',
    bioAm: 'ቤተሰቦች ለወሊድ እንዲዘጋጁ እና ከወሊድ በኋላ ከአዲሱ ሁኔታ ጋር እንዲላመዱ ይረዳሉ። ስለ አራስ እንክብካቤና አመጋገብ ተግባራዊ ድጋፍ ይሰጣሉ።'
  }
]

const facilities = [
  {
    id: 'demo-facility-imaging', displayOrder: 1,
    nameEn: 'Ultrasound & Diagnostic Imaging', nameAm: 'አልትራሳውንድና የምስል ምርመራ',
    categoryEn: 'Imaging', categoryAm: 'የምስል ምርመራ',
    descriptionEn: 'A dedicated ultrasound room for clinician-referred imaging during pregnancy, with a private space to prepare and ask questions.',
    descriptionAm: 'በእርግዝና ወቅት በሐኪም ትእዛዝ የሚደረግ የአልትራሳውንድ ምርመራ፣ ለዝግጅትና ጥያቄ ለመጠየቅ የግል ቦታ ያለው።'
  },
  {
    id: 'demo-facility-lab', displayOrder: 2,
    nameEn: 'Clinical Laboratory', nameAm: 'የሕክምና ላቦራቶሪ',
    categoryEn: 'Laboratory', categoryAm: 'ላቦራቶሪ',
    descriptionEn: 'A sample collection area for clinician-ordered tests. Care teams explain how to prepare and how results are shared.',
    descriptionAm: 'በሐኪም ትእዛዝ ለሚደረጉ ምርመራዎች ናሙና መሰብሰቢያ ቦታ። የጤና ቡድኑ ዝግጅቱን እና ውጤቱ እንዴት እንደሚደርስዎት ያስረዳል።'
  },
  {
    id: 'demo-facility-maternity', displayOrder: 3,
    nameEn: 'Maternity & Family Support', nameAm: 'የወሊድና የቤተሰብ ድጋፍ',
    categoryEn: 'Maternity', categoryAm: 'ወሊድ',
    descriptionEn: 'A private space for birth preparation, postnatal consultations, and newborn feeding support for mothers and their families.',
    descriptionAm: 'ለወሊድ ዝግጅት፣ ለድኅረ ወሊድ ምክክር እና ለአራስ አመጋገብ ድጋፍ ለእናቶችና ለቤተሰቦቻቸው የተዘጋጀ የግል ቦታ።'
  }
]

export async function seedDoctorExamples(tx) {
  const oldNames = [["Dr. Selam Tesfaye","ዶ/ር ሰላም ተስፋዬ"],["Dr. Hana Bekele","ዶ/ር ሐና በቀለ"],["Meron Tadesse","ሜሮን ታደሰ"]]
  for (const [index, [nameEn, nameAm]] of oldNames.entries()) {
    const doctor = doctors[index]
    await tx.doctor.updateMany({
      where: { id: doctor.id, nameEn, nameAm },
      data: { nameEn: doctor.nameEn, nameAm: doctor.nameAm }
    })
  }
  for (const entry of doctors) {
    await tx.doctor.upsert({ where: { id: entry.id }, update: {}, create: entry })
  }
}

export async function attachDoctorExamplePhotos(tx) {
  for (const { id, nameEn, nameAm, photoUrl } of doctors) {
    await tx.doctor.updateMany({ where: { id, nameEn, nameAm, photoUrl: null }, data: { photoUrl } })
  }
}

export async function seedDirectory(tx) {
  await seedDoctorExamples(tx)
  for (const entry of facilities) {
    await tx.facility.upsert({ where: { id: entry.id }, update: {}, create: entry })
  }
}

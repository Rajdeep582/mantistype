import { series } from "./course";
// Original practice correspondence and notices. Keep full reference texts off the test route.
const notices = [
  "The town library will remain open on Saturday mornings throughout the summer. Residents may return borrowed items at the front desk or use the drop box near the north gate.",
  "Following a review of the current timetable, the committee agreed to add a second service between the station and the market. The revised schedule will take effect next month.",
  "Applications for the scholarship are due by the last working day of June. A completed form must include the name of the institution and an address for correspondence.",
  "A printed receipt will be issued for each payment. If a payment appears twice on your statement, please submit a copy of both entries with your reference number.",
  "During the inspection, staff found that several signs were difficult to read from the road. New signs will be installed before the entrance reopens to visitors.",
  "All departments have been asked to review the attached minutes. Corrections should reach the secretary at least two days before the next meeting.",
  "Work on the east wing has resumed after a short delay. Visitors who need assistance may contact the information desk on the ground floor.",
  "The records office is transferring its older files to a digital archive. Original copies will remain available for inspection by appointment.",
  "A public meeting will be held at the community centre on Friday. The agenda includes a proposal to improve the playground and extend the footpath.",
  "Each participant will receive a folder containing a map, a list of contacts and a short survey. Please return the survey before leaving the hall.",
  "Training will be offered in small groups over a period of three weeks. Attendance is voluntary, and materials will be available in both print and digital form.",
  "An updated inventory must reach the district office by noon on Wednesday. Please list all repairs separately and attach the relevant invoices.",
];
const court = [
  "The matter came before the court on the date fixed for hearing. Both parties were present and requested time to review the documents placed on record.",
  "The applicant stated that the original receipt had been submitted to the office on the previous working day. A certified copy was presented for inspection.",
  "Counsel for the respondent submitted a written reply. The registry was directed to provide a copy to the applicant and retain the original with the case papers.",
  "After considering the submissions, the court directed that the matter be listed for further hearing. Notice of the revised date shall be issued to both parties.",
];
const hindi = [
  "नगर पुस्तकालय में बच्चों के लिए हर शनिवार कहानी पढ़ने का कार्यक्रम रखा गया है। सभी परिवार इस कार्यक्रम में भाग ले सकते हैं।",
  "विद्यालय के प्रांगण में सुबह से ही चहल पहल थी। विद्यार्थी अपने नए मित्रों के साथ मिलकर पौधे लगा रहे थे।",
  "गाँव में पानी की बचत के लिए एक नई योजना शुरू हुई है। वर्षा का पानी इकट्ठा करने के लिए छोटे तालाब बनाए जा रहे हैं।",
  "आज की बैठक में कार्यालय के समय और आने वाले त्योहार की तैयारी पर चर्चा हुई। अगली बैठक सोमवार को होगी।",
  "हर दिन कुछ समय अभ्यास करने से धीरे धीरे गति बढ़ती है। सही शब्द लिखने पर ध्यान देना भी आवश्यक है।",
];
export function transcription(id: string) {
  if (id === "chat")
    return series(
      [
        "Thank you for contacting us. How can I help you today?",
        "I can check the delivery date for you. Could you share the order number?",
        "The parcel has reached the local office. You should receive a message this afternoon.",
        "I have updated your request. Is there anything else I can do for you?",
        "Thanks for waiting. I will email a copy of your receipt now.",
      ],
      18,
    );
  // These thirteen notices total 2,000 keystrokes including their twelve separators.
  if (id === "dest") {
    const passages = [
      ...notices,
      "A copy of this notice is available in the district office. For printed copies, please contact the information desk before Friday afternoon.",
    ];
    return series(passages, passages.length);
  }
  return series(id === "court" ? court : id === "hindi" ? hindi : notices, 140);
}

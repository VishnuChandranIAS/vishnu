"""Everything you may want to edit: holidays, festivals, days, captions. Keys are (month, day)."""
from datetime import date, timedelta
YEAR = 2027
# Tamil Nadu Government public holidays 2027, G.O. (Ms.) No. 613
HOLIDAYS = {
 (1,1): [("ஆங்கிலப் புத்தாண்டு","New Year's Day")], (1,15): [("பொங்கல்","Pongal")], (1,16): [("திருவள்ளுவர் நாள்","Thiruvalluvar Day")],
 (1,17): [("உழவர் திருநாள்","Uzhavar Thirunal")], (1,22): [("தைப்பூசம்","Thai Poosam")], (1,26): [("குடியரசு நாள்","Republic Day")],
 (3,10): [("ரம்ஜான்","Ramzan (Idu'l Fitr)")], (3,26): [("புனித வெள்ளி","Good Friday")],
 (4,1): [("வங்கி ஆண்டுக் கணக்கு முடிவு","Annual closing, banks only")], (4,7): [("தெலுங்கு புத்தாண்டு","Telugu New Year")],
 (4,14): [("தமிழ்ப் புத்தாண்டு","Tamil New Year"),("அம்பேத்கர் பிறந்தநாள்","Ambedkar Birthday")], (4,19): [("மகாவீர் ஜெயந்தி","Mahaveer Jayanthi")],
 (5,1): [("மே தினம்","May Day")], (5,17): [("பக்ரீத்","Bakrid (Idu'l Azha)")], (6,15): [("மொகரம்","Muharram")],
 (8,15): [("சுதந்திர நாள்","Independence Day"),("மிலாடி நபி","Milad-un-Nabi")], (8,25): [("கிருஷ்ண ஜெயந்தி","Krishna Jayanthi")],
 (9,4): [("விநாயகர் சதுர்த்தி","Vinayakar Chathurthi")], (10,2): [("காந்தி ஜெயந்தி","Gandhi Jayanthi")],
 (10,8): [("ஆயுத பூஜை","Ayutha Pooja")], (10,9): [("விஜயதசமி","Vijaya Dasami")], (10,28): [("தீபாவளி","Deepavali")], (12,25): [("கிறிஸ்துமஸ்","Christmas")],
}
# Tamil festivals and observances (not government holidays)
FESTIVALS = {
 (1,14): ("போகி","Bhogi"), (2,6): ("தை அமாவாசை","Thai Amavasai"), (2,21): ("மாசி மகம்","Masi Magam"), (3,6): ("மகா சிவராத்திரி","Maha Shivaratri"),
 (3,22): ("பங்குனி உத்திரம்","Panguni Uthiram"), (4,20): ("சித்ரா பௌர்ணமி","Chithra Pournami"), (5,20): ("வைகாசி விசாகம்","Vaikasi Visakam"),
 (7,18): ("தமிழ்நாடு நாள்","Tamil Nadu Day"), (8,2): ("ஆடி அமாவாசை","Aadi Amavasai"), (8,3): ("ஆடிப்பெருக்கு","Aadi Perukku"), (8,5): ("ஆடிப்பூரம்","Aadi Pooram"),
 (8,13): ("வரலட்சுமி விரதம்","Varalakshmi Viratham"), (8,17): ("ஆவணி அவிட்டம்","Avani Avittam"), (9,29): ("மகாளய அமாவாசை","Mahalaya Amavasai"),
 (9,30): ("நவராத்திரி தொடக்கம்","Navarathiri begins"), (11,4): ("சூரசம்ஹாரம்","Soorasamharam"), (12,11): ("கார்த்திகை தீபம்","Karthigai Deepam"),
}
# ELCOT and technology days
DAYS = {
 (1,28): "Data Privacy Day", (2,9): "Safer Internet Day", (2,28): "National Science Day", (3,8): "Women's Day", (3,21): "ELCOT turns 50",
 (4,22): "Girls in ICT Day", (5,11): "National Technology Day", (5,17): "World Telecom Day", (6,5): "Environment Day", (7,15): "World Youth Skills Day",
 (9,5): "Teachers' Day", (9,15): "Engineers' Day", (10,14): "E-Waste Day", (10,28): "Animation Day", (11,14): "Children's Day", (11,30): "Computer Security Day", (12,2): "Computer Literacy Day",
}
CAPTIONS = [("ELCOSEZ IT parks","தகவல் தொழில்நுட்பப் பூங்காக்கள்"),("Aadhaar services","ஆதார் சேவைகள்"),("Fifty years of ELCOT","எல்காட் 50 ஆண்டுகள்"),("AVGC-XR","அனிமேஷன், காட்சி விளைவுகள், கேமிங்"),
 ("IT towers","தகவல் தொழில்நுட்பக் கோபுரங்கள்"),("IT procurement","கணினிக் கொள்முதல்"),("Data centre","தரவு மையம்"),("e-Governance","மின் ஆளுமை"),
 ("Telecom","தொலைத்தொடர்பு"),("Animation","அனிமேஷன்"),("Eight parks, one state","தமிழ்நாடு முழுவதும் பூங்காக்கள்"),("Emerging technologies","வளர்ந்து வரும் தொழில்நுட்பங்கள்")]
EN = "January February March April May June July August September October November December".split()
TA = "ஜனவரி பிப்ரவரி மார்ச் ஏப்ரல் மே ஜூன் ஜூலை ஆகஸ்ட் செப்டம்பர் அக்டோபர் நவம்பர் டிசம்பர்".split()
WD = [("Sun","ஞாயிறு"),("Mon","திங்கள்"),("Tue","செவ்வாய்"),("Wed","புதன்"),("Thu","வியாழன்"),("Fri","வெள்ளி"),("Sat","சனி")]
# First day of each Tamil month, Vakya reckoning as used on printed Tamil calendars
TM = [(date(2026,12,16),"மார்கழி"),(date(2027,1,15),"தை"),(date(2027,2,13),"மாசி"),(date(2027,3,15),"பங்குனி"),(date(2027,4,14),"சித்திரை"),(date(2027,5,15),"வைகாசி"),
 (date(2027,6,16),"ஆனி"),(date(2027,7,17),"ஆடி"),(date(2027,8,18),"ஆவணி"),(date(2027,9,18),"புரட்டாசி"),(date(2027,10,18),"ஐப்பசி"),(date(2027,11,17),"கார்த்திகை"),(date(2027,12,17),"மார்கழி")]
def tamil(d):
    s, n = [t for t in TM if t[0] <= d][-1]; return n, (d-s).days+1

// The "Did you know?" card and the Back button on the "Who's working out?" page. Uses the page's globals: $, today.
// Everyone sees the same fact all day, and a new one the next day. Tapping the card shows another.
// Each one was checked against the source named with it (December 2026). Keep new ones short, friendly to kids, and sourced:
//   CDC: cdc.gov/physical-activity-basics (benefits, adults, children) and cdc.gov/sleep/about
//   British Journal of Sports Medicine: 2022 review of 16 studies of muscle-strengthening activity
//   Harvard Health: "Strength training, Part I", "Use strength training to help ward off chronic disease", and grip strength (PURE study)
//   NIH: newsinhealth.nih.gov on strength training and aging
//   American Heart Association: newsroom.heart.org, fruit and vegetable study, 2021
//   Sports Medicine 2022: pubmed 35147898 (walking breaks), Strength & Conditioning Journal 2022: pubmed 35438660 (varying exercises)
const FACTS = [
  ['Just one workout can help you sleep better.', 'CDC'],
  ['30 to 60 minutes of strength training a week is linked to a 10 to 20% lower risk of dying early.', 'British Journal of Sports Medicine'],
  ['Being active helps kids pay attention and remember what they learn.', 'CDC'],
  ['Muscle starts to shrink between ages 30 and 40. Strength training slows that down.', 'Harvard Health, NIH'],
  ['Five servings of fruits and vegetables a day is linked to a longer life. The best mix was 2 fruits and 3 vegetables.', 'American Heart Association'],
  ['A single workout can ease worried, anxious feelings.', 'CDC'],
  ['Moving your body makes your bones stronger, not just your muscles.', 'CDC'],
  ['A few minutes of easy walking after a meal keeps your blood sugar steadier than sitting does.', 'Sports Medicine'],
  ['Kids ages 6 to 12 need 9 to 12 hours of sleep a night.', 'CDC'],
  ['Strength and cardio make a great team. People who do both have a much lower risk of dying early than people who do neither.', 'British Journal of Sports Medicine'],
  ['It’s never too late to start. Strength training helps in much the same ways at every age.', 'NIH'],
  ['Regular activity lowers the risk of dementia, so your workout is good for your brain too.', 'CDC'],
  ['A strong grip says a lot about your health. In one big study it predicted heart trouble better than blood pressure did.', 'Harvard Health'],
  ['Ten more minutes of movement a day makes a difference.', 'CDC'],
  ['Changing some of your exercises on a plan can help you get stronger. Switching them at random can slow you down.', 'Strength & Conditioning Journal'],
  ['People who get enough sleep get sick less often.', 'CDC'],
  ['Regular activity lowers the risk of heart disease, stroke and type 2 diabetes.', 'CDC'],
  ['Strong legs keep everyday things easy, like climbing stairs and getting out of a chair.', 'NIH'],
  ['150 minutes of activity a week sounds like a lot, but it’s only about 22 minutes a day.', 'CDC'],
  ['Leafy greens are some of the best vegetables you can eat. Fruit juice and potatoes didn’t give the same boost.', 'American Heart Association'],
  ['Regular activity lowers the risk of 8 kinds of cancer.', 'CDC'],
  ['You don’t need hours in the gym. About 30 minutes of strength training twice a week does a lot.', 'Harvard Health'],
  ['Staying active improves your balance, which helps prevent falls.', 'CDC'],
  ['Adults need at least 7 hours of sleep a night. It helps your mood, your heart and your memory.', 'CDC'],
  ['For adults under 60, most of the longer-life benefit of walking comes by 8,000 to 10,000 steps a day.', 'CDC'],
  ['Regular activity lowers the risk of depression, for kids and grown-ups.', 'CDC'],
];
let factSkip = 0;   // how many times the card was tapped
const factCard = () => {
  const [text, from] = FACTS[(Math.floor(Date.parse(today() + 'T00:00:00Z') / 864e5) + factSkip) % FACTS.length];
  return `<button class="fact" id="fact" onclick="nextFact()"><span aria-hidden="true">💡</span><span aria-live="polite"><b>Did you know?</b>${text}<small>Source: ${from} · Tap for another</small></span></button>`;
};
function nextFact(){ factSkip++; $('fact').outerHTML = factCard(); $('fact').focus(); }

// Back to the page that opened the app. From a home screen icon there isn't one, so go to the dashboard's Workouts page.
const DASHBOARD = 'https://brandonbrews.github.io/b-d-a-b-e-family-dashboard/workouts';
function leaveApp(){ if (document.referrer && history.length > 1) history.back(); else location.href = DASHBOARD; }

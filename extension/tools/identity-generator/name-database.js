/**
 * Advance Toolkit — Multi-Region Fictional Name Dataset & Metadata
 * Strictly for software testing, UI/UX fixtures, QA databases, and fictional characters.
 * © 2026 Bikash Ahammed. All Rights Reserved.
 */

export const CORE_DATASET_VERSION = '2026.1.0';

export const DATASET_SOURCES = [
  {
    name: 'US SSA & Census Public Domain Name Distributions',
    license: 'Public Domain (US Government Open Data)',
    coverage: 'US / North America given & family name frequency pools',
  },
  {
    name: 'UK ONS & Open Government Licence Name Tables',
    license: 'Open Government Licence v3.0 (OGL)',
    coverage: 'United Kingdom & Commonwealth naming conventions',
  },
  {
    name: 'Unicode CLDR & Open Multilingual Transliteration Norms',
    license: 'Unicode License v3',
    coverage: 'Romanized & native scripts across South Asia, East Asia, Europe & Latin America',
  },
  {
    name: 'Curated Synthetic Gender-Neutral & International QA Pools',
    license: 'MIT / Open Synthetic Test Fixtures',
    coverage: 'Balanced non-binary, cross-cultural & professional test personas',
  },
];

export const REGION_CATALOG = [
  {
    code: 'US',
    name: 'United States',
    nationality: 'American',
    language: 'English (US)',
    timezone: 'America/New_York',
    nameOrder: 'western',
    phonePrefix: '+1',
    phoneFormat: 'reserved-nanp',
    cities: [
      { city: 'Austin', state: 'TX', postal: '78701', tz: 'America/Chicago' },
      { city: 'Seattle', state: 'WA', postal: '98101', tz: 'America/Los_Angeles' },
      { city: 'Denver', state: 'CO', postal: '80202', tz: 'America/Denver' },
      { city: 'Boston', state: 'MA', postal: '02108', tz: 'America/New_York' },
      { city: 'Chicago', state: 'IL', postal: '60601', tz: 'America/Chicago' },
      { city: 'Raleigh', state: 'NC', postal: '27601', tz: 'America/New_York' },
    ],
    maleFirst: {
      modern: ['Liam', 'Noah', 'Ethan', 'Mason', 'Lucas', 'Logan', 'Caleb', 'Owen', 'Carter', 'Landon', 'Hudson', 'Grayson', 'Brooks', 'Nolan', 'Miles', 'Sawyer'],
      traditional: ['Daniel', 'James', 'Michael', 'William', 'Robert', 'David', 'Thomas', 'Charles', 'Joseph', 'Edward', 'Richard', 'Samuel', 'Henry', 'Arthur', 'George', 'Benjamin'],
      professional: ['Nathan', 'Andrew', 'Christopher', 'Matthew', 'Jonathan', 'Nicholas', 'Patrick', 'Grant', 'Spencer', 'Elliott', 'Trevor', 'Garrett', 'Preston', 'Harrison'],
    },
    femaleFirst: {
      modern: ['Olivia', 'Emma', 'Sophia', 'Ava', 'Harper', 'Aria', 'Chloe', 'Layla', 'Zoey', 'Nora', 'Riley', 'Paisley', 'Hazel', 'Aurora', 'Savannah', 'Everly'],
      traditional: ['Emily', 'Elizabeth', 'Margaret', 'Catherine', 'Sarah', 'Rachel', 'Hannah', 'Grace', 'Rebecca', 'Abigail', 'Claire', 'Eleanor', 'Caroline', 'Lydia', 'Victoria', 'Ruth'],
      professional: ['Lauren', 'Morgan', 'Natalie', 'Madeline', 'Allison', 'Katherine', 'Audrey', 'Jacqueline', 'Valerie', 'Monica', 'Samantha', 'Brooke', 'Paige', 'Sydney'],
    },
    neutralFirst: {
      modern: ['Jordan', 'Taylor', 'Avery', 'Quinn', 'Rowan', 'Sage', 'Emerson', 'Finley', 'River', 'Skyler', 'Parker', 'Peyton', 'Hayden', 'Dakota', 'Kendall', 'Charlie'],
      traditional: ['Alex', 'Morgan', 'Casey', 'Jamie', 'Robin', 'Cameron', 'Jesse', 'Riley', 'Kerry', 'Pat', 'Terry', 'Lee', 'Dana', 'Francis'],
      professional: ['Devon', 'Blake', 'Drew', 'Reese', 'Ellis', 'Sidney', 'Logan', 'Harper', 'Phoenix', 'Micah', 'Sloan', 'Tatum'],
    },
    middle: ['Lee', 'Ray', 'Cole', 'Dean', 'Jude', 'Grant', 'Blake', 'Mae', 'Ann', 'Rose', 'Claire', 'Grace', 'Jane', 'Lynn', 'Reid', 'Scott', 'Hayes', 'Quinn', 'Ross', 'Brooks'],
    last: ['Morgan', 'Carter', 'Hayes', 'Bennett', 'Brooks', 'Foster', 'Sullivan', 'Parker', 'Reynolds', 'Griffin', 'Reed', 'Collins', 'Cooper', 'Stewart', 'Price', 'Russell', 'Jenkins', 'Simmons', 'Wallace', 'West', 'Coleman', 'Bryant', 'Alexander', 'Hamilton', 'Graham', 'Porter', 'Fisher', 'Henderson', 'Patterson', 'Warren', 'Crawford', 'Howard', 'Sanders', 'Perry', 'Powell', 'Hughes'],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    nationality: 'British',
    language: 'English (UK)',
    timezone: 'Europe/London',
    nameOrder: 'western',
    phonePrefix: '+44',
    phoneFormat: 'reserved-uk',
    cities: [
      { city: 'London', state: 'Greater London', postal: 'EC1A 1BB', tz: 'Europe/London' },
      { city: 'Manchester', state: 'Greater Manchester', postal: 'M1 1AE', tz: 'Europe/London' },
      { city: 'Bristol', state: 'South West', postal: 'BS1 4TR', tz: 'Europe/London' },
      { city: 'Edinburgh', state: 'Scotland', postal: 'EH1 1YZ', tz: 'Europe/London' },
      { city: 'Leeds', state: 'West Yorkshire', postal: 'LS1 1UR', tz: 'Europe/London' },
    ],
    maleFirst: {
      modern: ['Oliver', 'George', 'Arthur', 'Leo', 'Oscar', 'Theo', 'Freddie', 'Archie', 'Alfie', 'Finley', 'Jude', 'Toby', 'Louie', 'Jasper'],
      traditional: ['Edward', 'William', 'Henry', 'Charles', 'Thomas', 'James', 'Alistair', 'Nigel', 'Graham', 'Philip', 'Gareth', 'Malcolm', 'Duncan', 'Rupert'],
      professional: ['Sebastian', 'Callum', 'Hamish', 'Benedict', 'Dominic', 'Fraser', 'Julian', 'Simon', 'Oliver', 'Hugh', 'Lawrence', 'Rowan'],
    },
    femaleFirst: {
      modern: ['Amelia', 'Isla', 'Freya', 'Poppy', 'Willow', 'Evie', 'Maisie', 'Sienna', 'Phoebe', 'Ruby', 'Imogen', 'Rosie', 'Matilda', 'Florence'],
      traditional: ['Charlotte', 'Eleanor', 'Beatrice', 'Harriet', 'Georgina', 'Philippa', 'Fiona', 'Catriona', 'Meredith', 'Josephine', 'Victoria', 'Alice'],
      professional: ['Clara', 'Niamh', 'Gemma', 'Hannah', 'Sophie', 'Lucy', 'Helena', 'Louisa', 'Felicity', 'Annabelle', 'Miranda', 'Camilla'],
    },
    neutralFirst: {
      modern: ['Rowan', 'Charlie', 'Finley', 'Quinn', 'Frankie', 'Wren', 'Sage', 'Eden', 'Harley', 'Stevie', 'Indigo', 'Oakley'],
      traditional: ['Robin', 'Ashley', 'Lindsay', 'Evelyn', 'Hilary', 'Lesley', 'Francis', 'Kim', 'Alex', 'Sam', 'Morgan', 'Jamie'],
      professional: ['Ellis', 'Bryn', 'Rowan', 'Sasha', 'Blair', 'Darcy', 'Kieran', 'Morgan', 'Avery', 'Taylor'],
    },
    middle: ['James', 'Arthur', 'John', 'Albert', 'Rose', 'May', 'Jane', 'Louise', 'Claire', 'Anne', 'Fay', 'Lloyd', 'Hugh', 'Paul'],
    last: ['Whitaker', 'Fletcher', 'Bramwell', 'Hargreaves', 'Sutcliffe', 'Ashworth', 'Barton', 'Kensington', 'Pemberton', 'Thornton', 'Chadwick', 'Redmayne', 'Vaughn', 'Crossley', 'Dalton', 'Ellison', 'Fairfax', 'Galloway', 'Holbrook', 'Langley', 'Morton', 'Newell', 'Prescott', 'Radcliffe', 'Shepherd', 'Tate', 'Walton', 'Yates'],
  },
  {
    code: 'CA',
    name: 'Canada',
    nationality: 'Canadian',
    language: 'English / French',
    timezone: 'America/Toronto',
    nameOrder: 'western',
    phonePrefix: '+1',
    phoneFormat: 'reserved-nanp',
    cities: [
      { city: 'Toronto', state: 'ON', postal: 'M5V 2T6', tz: 'America/Toronto' },
      { city: 'Vancouver', state: 'BC', postal: 'V6B 1A1', tz: 'America/Vancouver' },
      { city: 'Montreal', state: 'QC', postal: 'H2Y 1C6', tz: 'America/Toronto' },
      { city: 'Calgary', state: 'AB', postal: 'T2P 1J9', tz: 'America/Edmonton' },
      { city: 'Ottawa', state: 'ON', postal: 'K1P 5G4', tz: 'America/Toronto' },
    ],
    maleFirst: {
      modern: ['Liam', 'Noah', 'Lucas', 'Nathan', 'Felix', 'Maverick', 'Leo', 'Olivier', 'Gabriel', 'Tristan', 'Rafael', 'Cedric'],
      traditional: ['Marc', 'Jean', 'Philippe', 'Martin', 'Gordon', 'Douglas', 'Kenneth', 'Bruce', 'Raymond', 'Donald', 'Allan', 'Stewart'],
      professional: ['Sebastien', 'Mathieu', 'Cameron', 'Benoit', 'Alexandre', 'Etienne', 'Colin', 'Brendan', 'Trevor', 'Malcolm', 'Gavin'],
    },
    femaleFirst: {
      modern: ['Olivia', 'Chloe', 'Maya', 'Zoe', 'Lea', 'Camille', 'Amelie', 'Jade', 'Mila', 'Claire', 'Delphine', 'Avery'],
      traditional: ['Genevieve', 'Catherine', 'Suzanne', 'Helene', 'Louise', 'Margaret', 'Marianne', 'Valerie', 'Denise', 'Sylvie', 'Claire'],
      professional: ['Nadia', 'Audrey', 'Stephanie', 'Gabrielle', 'Juliette', 'Isabelle', 'Sabrina', 'Melissa', 'Danielle', 'Veronique'],
    },
    neutralFirst: {
      modern: ['Charlie', 'Alexie', 'Sasha', 'Remi', 'Eden', 'Dominique', 'Quinn', 'River', 'Jordan', 'Taylor', 'Rowan'],
      traditional: ['Camille', 'Claude', 'Dominique', 'Alex', 'Morgan', 'Robin', 'Jamie', 'Francis', 'Stacey', 'Kelly'],
      professional: ['Maxime', 'Ariel', 'Morgan', 'Taylor', 'Jesse', 'Sidney', 'Kendall', 'Skylar', 'Avery'],
    },
    middle: ['Jean', 'Marc', 'Paul', 'Marie', 'Claire', 'Anne', 'Lynn', 'Lee', 'Andre', 'Luc', 'Rose', 'Grace'],
    last: ['Tremblay', 'Gagnon', 'Roy', 'Cote', 'Bouchard', 'Gauthier', 'Morin', 'Lavoie', 'Fortin', 'MacDonald', 'Campbell', 'Fraser', 'MacLeod', 'Morrison', 'Sinclair', 'Mercier', 'Pelletier', 'Boucher', 'Bergeron', 'Leblanc', 'Chartrand', 'Simard'],
  },
  {
    code: 'AU',
    name: 'Australia',
    nationality: 'Australian',
    language: 'English (AU)',
    timezone: 'Australia/Sydney',
    nameOrder: 'western',
    phonePrefix: '+61',
    phoneFormat: 'reserved-au',
    cities: [
      { city: 'Sydney', state: 'NSW', postal: '2000', tz: 'Australia/Sydney' },
      { city: 'Melbourne', state: 'VIC', postal: '3000', tz: 'Australia/Melbourne' },
      { city: 'Brisbane', state: 'QLD', postal: '4000', tz: 'Australia/Brisbane' },
      { city: 'Perth', state: 'WA', postal: '6000', tz: 'Australia/Perth' },
      { city: 'Adelaide', state: 'SA', postal: '5000', tz: 'Australia/Adelaide' },
    ],
    maleFirst: {
      modern: ['Lachlan', 'Cooper', 'Hudson', 'Flynn', 'Hunter', 'Bodhi', 'Jaxon', 'Kai', 'Liam', 'Levi', 'Mason', 'Archer'],
      traditional: ['Hamish', 'Angus', 'Mitchell', 'Brendan', 'Craig', 'Shane', 'Darren', 'Murray', 'Wayne', 'Warwick', 'Russell'],
      professional: ['Callum', 'Trent', 'Nathan', 'Cameron', 'Jarrod', 'Heath', 'Alistair', 'Kieran', 'Gareth', 'Damien'],
    },
    femaleFirst: {
      modern: ['Matilda', 'Isla', 'Willow', 'Hazel', 'Ruby', 'Sienna', 'Harper', 'Indie', 'Zoe', 'Piper', 'Billie', 'Mackenzie'],
      traditional: ['Kylie', 'Bronwyn', 'Fiona', 'Heather', 'Bridget', 'Alison', 'Belinda', 'Simone', 'Claire', 'Tamsin', 'Georgia'],
      professional: ['Tahlia', 'Hayley', 'Kirsten', 'Natalie', 'Lauren', 'Stephanie', 'Emma', 'Brooke', 'Rebecca', 'Hannah'],
    },
    neutralFirst: {
      modern: ['Kai', 'River', 'Rowan', 'Charlie', 'Billy', 'Harper', 'Marley', 'Riley', 'Frankie', 'Indigo', 'Darcy'],
      traditional: ['Ashley', 'Kim', 'Alex', 'Sam', 'Morgan', 'Robin', 'Jamie', 'Kerry', 'Lee', 'Dale'],
      professional: ['Jordan', 'Taylor', 'Cameron', 'Casey', 'Hayden', 'Drew', 'Quinn', 'Bailey', 'Ellis'],
    },
    middle: ['James', 'Scott', 'Mark', 'Anne', 'May', 'Rose', 'Jean', 'Dale', 'Glen', 'Jade', 'Rae'],
    last: ['Gallagher', 'Mackenzie', "O'Connor", 'Callaghan', 'Sutherland', 'Kerr', 'Byrne', 'Mahoney', 'Cavanagh', 'Donnelly', 'Doyle', 'Fitzgerald', 'Matthews', 'Nicholson', 'Baxter', 'Pearce', 'Hawkins', 'Walsh', 'Johnston', 'McCarthy'],
  },
  {
    code: 'BD',
    name: 'Bangladesh',
    nationality: 'Bangladeshi',
    language: 'Bengali / English',
    timezone: 'Asia/Dhaka',
    nameOrder: 'western',
    phonePrefix: '+880',
    phoneFormat: 'reserved-bd',
    cities: [
      { city: 'Dhaka', state: 'Dhaka Division', postal: '1205', tz: 'Asia/Dhaka' },
      { city: 'Chattogram', state: 'Chattogram Division', postal: '4000', tz: 'Asia/Dhaka' },
      { city: 'Sylhet', state: 'Sylhet Division', postal: '3100', tz: 'Asia/Dhaka' },
      { city: 'Rajshahi', state: 'Rajshahi Division', postal: '6000', tz: 'Asia/Dhaka' },
      { city: 'Khulna', state: 'Khulna Division', postal: '9000', tz: 'Asia/Dhaka' },
    ],
    maleFirst: {
      modern: ['Ayan', 'Zayan', 'Arif', 'Tanvir', 'Nabil', 'Rafi', 'Farhan', 'Sajid', 'Tahmid', 'Samin', 'Mahir', 'Shafin', 'Nafis', 'Arib'],
      traditional: ['Kamal', 'Tariq', 'Mahmud', 'Habib', 'Ashraf', 'Rashed', 'Mizan', 'Fazlul', 'Anwar', 'Shafiq', 'Harun', 'Latif'],
      professional: ['Mahbub', 'Imran', 'Saiful', 'Faisal', 'Hasib', 'Rakib', 'Mehedi', 'Shahriar', 'Jubayer', 'Rashedul', 'Towhid', 'Salman'],
    },
    femaleFirst: {
      modern: ['Anika', 'Lamia', 'Tania', 'Nadia', 'Samira', 'Maliha', 'Zarin', 'Subah', 'Nafisa', 'Fariha', 'Raisa', 'Nusrat', 'Sadia', 'Afrin', 'Tasnim'],
      traditional: ['Nasrin', 'Parvin', 'Tahmina', 'Farhana', 'Salma', 'Rehana', 'Shirin', 'Rokeya', 'Monira', 'Sabina', 'Yasmin', 'Dilara'],
      professional: ['Tasneem', 'Humaira', 'Sumaiya', 'Moushumi', 'Sharmin', 'Farzana', 'Roksana', 'Meher', 'Bushra', 'Sanjida', 'Nabila'],
    },
    neutralFirst: {
      modern: ['Tanim', 'Samin', 'Noor', 'Kiran', 'Ahsan', 'Shuvo', 'Rupa', 'Milon', 'Toma', 'Deep', 'Joy', 'Sagor'],
      traditional: ['Noor', 'Mukul', 'Kanak', 'Shanti', 'Chandan', 'Babul', 'Palash', 'Kajal', 'Suman', 'Tapan'],
      professional: ['Anis', 'Farid', 'Kiron', 'Nayan', 'Pritom', 'Sami', 'Rohan', 'Adib', 'Zayed', 'Rahi'],
    },
    middle: ['Hasan', 'Hossain', 'Uddin', 'Bin', 'Al', 'Ul', 'Akter', 'Binte', 'Jahan', 'Khatun', 'Ara', 'Chowdhury'],
    last: ['Rahman', 'Ahmed', 'Islam', 'Hossain', 'Chowdhury', 'Karim', 'Siddiqui', 'Khan', 'Miah', 'Sarkar', 'Talukder', 'Bhuiyan', 'Majumder', 'Barua', 'Patwary', 'Mahmud', 'Haider', 'Khandaker', 'Biswas', 'Mondal', 'Roy', 'Sen'],
    nativeScriptSamples: {
      prefix: 'ফাহিম / আনিকা (Romanized Test)',
      map: {
        Ayan: 'আয়ান', Arif: 'আরিফ', Tanvir: 'তানভীর', Nabil: 'নাবিল', Farhan: 'ফারহান', Sajid: 'সাজিদ',
        Kamal: 'কামাল', Tariq: 'তারিক', Imran: 'ইমরান', Faisal: 'ফয়সাল', Anika: 'আনিকা', Nadia: 'নাদিয়া',
        Nusrat: 'নুসরাত', Sadia: 'সাদিয়া', Rahman: 'রহমান', Ahmed: 'আহমেদ', Islam: 'ইসলাম',
        Chowdhury: 'চৌধুরী', Khan: 'খান', Hasan: 'হাসান', Karim: 'করিম', Hossain: 'হোসেন',
      },
    },
  },
  {
    code: 'IN',
    name: 'India',
    nationality: 'Indian',
    language: 'Hindi / English',
    timezone: 'Asia/Kolkata',
    nameOrder: 'western',
    phonePrefix: '+91',
    phoneFormat: 'reserved-in',
    cities: [
      { city: 'Bengaluru', state: 'Karnataka', postal: '560001', tz: 'Asia/Kolkata' },
      { city: 'Mumbai', state: 'Maharashtra', postal: '400001', tz: 'Asia/Kolkata' },
      { city: 'Pune', state: 'Maharashtra', postal: '411001', tz: 'Asia/Kolkata' },
      { city: 'Hyderabad', state: 'Telangana', postal: '500001', tz: 'Asia/Kolkata' },
      { city: 'Chennai', state: 'Tamil Nadu', postal: '600001', tz: 'Asia/Kolkata' },
    ],
    maleFirst: {
      modern: ['Aarav', 'Vivaan', 'Reyansh', 'Advait', 'Kabir', 'Vihaan', 'Atharv', 'Ishaan', 'Dhruv', 'Kiaan', 'Arjun', 'Rohan'],
      traditional: ['Rajesh', 'Suresh', 'Mahesh', 'Ramesh', 'Vikram', 'Ashok', 'Prakash', 'Anil', 'Sanjay', 'Venkat', 'Mohan', 'Narayan'],
      professional: ['Siddharth', 'Karthik', 'Nikhil', 'Pranav', 'Harsh', 'Abhishek', 'Anirudh', 'Dev', 'Karan', 'Varun', 'Gaurav', 'Tushar'],
    },
    femaleFirst: {
      modern: ['Aadhya', 'Ananya', 'Diya', 'Myra', 'Ira', 'Riya', 'Kiara', 'Saanvi', 'Navya', 'Meera', 'Zoya', 'Tara'],
      traditional: ['Lakshmi', 'Kavita', 'Sunita', 'Vandana', 'Padma', 'Meenakshi', 'Savita', 'Radha', 'Gayatri', 'Sita', 'Usha', 'Geeta'],
      professional: ['Priya', 'Neha', 'Shreya', 'Pooja', 'Anjali', 'Swati', 'Divya', 'Sneha', 'Ritika', 'Tanvi', 'Nandini', 'Aditi'],
    },
    neutralFirst: {
      modern: ['Arya', 'Kiran', 'Samar', 'Jiya', 'Neel', 'Harsh', 'Avi', 'Surya', 'Dev', 'Rishi', 'Shashi', 'Jyoti'],
      traditional: ['Kiran', 'Santosh', 'Suman', 'Prem', 'Kamal', 'Shashi', 'Amrit', 'Pritam', 'Bala', 'Mani'],
      professional: ['Anand', 'Deepak', 'Kiran', 'Nikhil', 'Sagar', 'Samir', 'Noor', 'Rani', 'Rohan', 'Sunny'],
    },
    middle: ['Kumar', 'Prasad', 'Nath', 'Chandra', 'Devi', 'Kumari', 'Bala', 'Rao', 'Raj', 'Shankar', 'Mohan'],
    last: ['Sharma', 'Patel', 'Verma', 'Iyer', 'Nair', 'Kulkarni', 'Deshmukh', 'Mehta', 'Kapoor', 'Joshi', 'Gupta', 'Reddy', 'Chatterjee', 'Banerjee', 'Agarwal', 'Malhotra', 'Menon', 'Pillai', 'Rao', 'Singh', 'Bhatt', 'Das'],
  },
  {
    code: 'PK',
    name: 'Pakistan',
    nationality: 'Pakistani',
    language: 'Urdu / English',
    timezone: 'Asia/Karachi',
    nameOrder: 'western',
    phonePrefix: '+92',
    phoneFormat: 'reserved-pk',
    cities: [
      { city: 'Lahore', state: 'Punjab', postal: '54000', tz: 'Asia/Karachi' },
      { city: 'Karachi', state: 'Sindh', postal: '74200', tz: 'Asia/Karachi' },
      { city: 'Islamabad', state: 'ICT', postal: '44000', tz: 'Asia/Karachi' },
      { city: 'Rawalpindi', state: 'Punjab', postal: '46000', tz: 'Asia/Karachi' },
    ],
    maleFirst: {
      modern: ['Hamza', 'Zain', 'Bilal', 'Saad', 'Ayaan', 'Daniyal', 'Haider', 'Rayyan', 'Shehryar', 'Huzaifa', 'Taimoor', 'Umar'],
      traditional: ['Tariq', 'Nasir', 'Javed', 'Khalid', 'Saleem', 'Aslam', 'Akram', 'Shahid', 'Rashid', 'Iqbal', 'Naeem', 'Zahid'],
      professional: ['Usman', 'Hassan', 'Kamran', 'Adnan', 'Salman', 'Adeel', 'Waqas', 'Farhan', 'Fawad', 'Ahsan', 'Yasir'],
    },
    femaleFirst: {
      modern: ['Aiza', 'Hira', 'Zoya', 'Maha', 'Mahira', 'Sana', 'Kinza', 'Anam', 'Alizeh', 'Hareem', 'Eshal', 'Mehwish'],
      traditional: ['Ayesha', 'Fatima', 'Zainab', 'Khadija', 'Nadia', 'Rubina', 'Samina', 'Farah', 'Shazia', 'Tahira', 'Uzma'],
      professional: ['Sadia', 'Huma', 'Nimra', 'Mariam', 'Amina', 'Sobia', 'Amna', 'Faiza', 'Javeria', 'Sidra'],
    },
    neutralFirst: {
      modern: ['Noor', 'Kiran', 'Zia', 'Aman', 'Shayan', 'Samar', 'Raza', 'Wali', 'Sabah', 'Farid'],
      traditional: ['Noor', 'Qamar', 'Rahat', 'Shams', 'Sadaf', 'Kiran', 'Nasim', 'Gul'],
      professional: ['Raza', 'Samar', 'Zia', 'Noor', 'Kamran', 'Sabah', 'Tariq', 'Aman'],
    },
    middle: ['Ali', 'Hussain', 'Raza', 'Ullah', 'Din', 'Nawaz', 'Bano', 'Begum', 'ul', 'Jahan'],
    last: ['Malik', 'Qureshi', 'Siddiqui', 'Mirza', 'Butt', 'Sheikh', 'Chaudhry', 'Raja', 'Baig', 'Hashmi', 'Afridi', 'Jaffri', 'Abbasi', 'Farooqui', 'Khan', 'Zaidi', 'Ansari', 'Gillani', 'Dar', 'Mughal'],
  },
  {
    code: 'DE',
    name: 'Germany',
    nationality: 'German',
    language: 'German',
    timezone: 'Europe/Berlin',
    nameOrder: 'western',
    phonePrefix: '+49',
    phoneFormat: 'reserved-eu',
    cities: [
      { city: 'Berlin', state: 'Berlin', postal: '10115', tz: 'Europe/Berlin' },
      { city: 'Munich', state: 'Bavaria', postal: '80331', tz: 'Europe/Berlin' },
      { city: 'Hamburg', state: 'Hamburg', postal: '20095', tz: 'Europe/Berlin' },
      { city: 'Frankfurt', state: 'Hesse', postal: '60311', tz: 'Europe/Berlin' },
    ],
    maleFirst: {
      modern: ['Leon', 'Paul', 'Jonas', 'Elias', 'Noah', 'Felix', 'Lukas', 'Finn', 'Ben', 'Emil', 'Maximilian', 'Moritz'],
      traditional: ['Johann', 'Heinrich', 'Werner', 'Klaus', 'Dieter', 'Helmut', 'Wolfgang', 'Ulrich', 'Stefan', 'Martin', 'Andreas'],
      professional: ['Tobias', 'Florian', 'Christian', 'Matthias', 'Sebastian', 'Jan', 'Philipp', 'Henrik', 'Dominik', 'Christoph'],
    },
    femaleFirst: {
      modern: ['Mia', 'Hannah', 'Emilia', 'Sophia', 'Emma', 'Lina', 'Clara', 'Lea', 'Mila', 'Johanna', 'Nele', 'Marie'],
      traditional: ['Greta', 'Helga', 'Ingrid', 'Ursula', 'Brigitte', 'Heike', 'Sabine', 'Anneliese', 'Kerstin', 'Petra', 'Susanne'],
      professional: ['Katharina', 'Julia', 'Laura', 'Franziska', 'Sarah', 'Nadine', 'Annika', 'Teresa', 'Veronika', 'Melanie'],
    },
    neutralFirst: {
      modern: ['Luca', 'Kim', 'Toni', 'Robin', 'Sasha', 'Alex', 'Janis', 'Mika', 'Kira', 'Noa'],
      traditional: ['Eike', 'Heike', 'Sascha', 'Gaby', 'Conny', 'Chris', 'Kim', 'Toni', 'Robin'],
      professional: ['Luca', 'Sascha', 'Alex', 'Kim', 'Robin', 'Max', 'Kilian', 'Dominik'],
    },
    middle: ['Karl', 'Otto', 'Ernst', 'Marie', 'Luise', 'Sophie', 'Maria', 'Georg', 'Hans', 'Paul'],
    last: ['Weber', 'Wagner', 'Becker', 'Hoffmann', 'Schulz', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Neumann', 'Schwarz', 'Zimmermann', 'Krueger', 'Hartmann', 'Lange', 'Werner', 'Schmitt', 'Lehmann', 'Keller'],
  },
  {
    code: 'FR',
    name: 'France',
    nationality: 'French',
    language: 'French',
    timezone: 'Europe/Paris',
    nameOrder: 'western',
    phonePrefix: '+33',
    phoneFormat: 'reserved-eu',
    cities: [
      { city: 'Paris', state: 'Ile-de-France', postal: '75001', tz: 'Europe/Paris' },
      { city: 'Lyon', state: 'Auvergne-Rhone-Alpes', postal: '69001', tz: 'Europe/Paris' },
      { city: 'Marseille', state: 'Provence-Alpes-Cote dAzur', postal: '13001', tz: 'Europe/Paris' },
      { city: 'Toulouse', state: 'Occitanie', postal: '31000', tz: 'Europe/Paris' },
    ],
    maleFirst: {
      modern: ['Gabriel', 'Raphael', 'Leo', 'Louis', 'Arthur', 'Jules', 'Lucas', 'Hugo', 'Mael', 'Adam', 'Enzo', 'Sacha'],
      traditional: ['Jean', 'Pierre', 'Henri', 'Jacques', 'Michel', 'Laurent', 'Francois', 'Alain', 'Philippe', 'Bernard', 'Claude'],
      professional: ['Antoine', 'Olivier', 'Julien', 'Sebastien', 'Nicolas', 'Thomas', 'Guillaume', 'Romain', 'Vincent', 'Damien'],
    },
    femaleFirst: {
      modern: ['Jade', 'Louise', 'Emma', 'Ambre', 'Alice', 'Rose', 'Chloé', 'Inès', 'Léa', 'Manon', 'Lina', 'Camille'],
      traditional: ['Claire', 'Genevieve', 'Helene', 'Marguerite', 'Simone', 'Colette', 'Martine', 'Monique', 'Nicole', 'Celine'],
      professional: ['Sophie', 'Caroline', 'Marion', 'Emilie', 'Valerie', 'Sandrine', 'Audrey', 'Charlotte', 'Marine', 'Pauline'],
    },
    neutralFirst: {
      modern: ['Sacha', 'Camille', 'Charlie', 'Noa', 'Eden', 'Andrea', 'Lou', 'Ange', 'Morgan', 'Alix'],
      traditional: ['Claude', 'Dominique', 'Camille', 'Maxime', 'Stephane', 'Yann', 'Rene', 'Leslie'],
      professional: ['Camille', 'Dominique', 'Maxime', 'Sacha', 'Alix', 'Morgan', 'Alex', 'Ariel'],
    },
    middle: ['Jean', 'Paul', 'Luc', 'Marie', 'Anne', 'Claire', 'Louise', 'Andre', 'Pierre', 'Rene'],
    last: ['Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard', 'Mercier'],
  },
  {
    code: 'IT',
    name: 'Italy',
    nationality: 'Italian',
    language: 'Italian',
    timezone: 'Europe/Rome',
    nameOrder: 'western',
    phonePrefix: '+39',
    phoneFormat: 'reserved-eu',
    cities: [
      { city: 'Milan', state: 'Lombardy', postal: '20121', tz: 'Europe/Rome' },
      { city: 'Rome', state: 'Lazio', postal: '00118', tz: 'Europe/Rome' },
      { city: 'Turin', state: 'Piedmont', postal: '10121', tz: 'Europe/Rome' },
      { city: 'Florence', state: 'Tuscany', postal: '50122', tz: 'Europe/Rome' },
    ],
    maleFirst: {
      modern: ['Leonardo', 'Francesco', 'Alessandro', 'Lorenzo', 'Mattia', 'Gabriele', 'Tommaso', 'Edoardo', 'Riccardo', 'Diego'],
      traditional: ['Giuseppe', 'Giovanni', 'Antonio', 'Mario', 'Luigi', 'Paolo', 'Carlo', 'Vincenzo', 'Pietro', 'Salvatore'],
      professional: ['Marco', 'Matteo', 'Andrea', 'Stefano', 'Davide', 'Federico', 'Luca', 'Daniele', 'Simone', 'Fabio'],
    },
    femaleFirst: {
      modern: ['Sofia', 'Giulia', 'Aurora', 'Ginevra', 'Beatrice', 'Alice', 'Vittoria', 'Emma', 'Greta', 'Camilla'],
      traditional: ['Maria', 'Anna', 'Rosa', 'Teresa', 'Lucia', 'Angela', 'Paola', 'Giovanna', 'Elena', 'Silvia'],
      professional: ['Chiara', 'Francesca', 'Sara', 'Martina', 'Valentina', 'Federica', 'Elisa', 'Laura', 'Alessia', 'Roberta'],
    },
    neutralFirst: {
      modern: ['Andrea', 'Noa', 'Alex', 'Sasha', 'Celeste', 'Nicola', 'Gabriele', 'Dani'],
      traditional: ['Andrea', 'Fiore', 'Felice', 'Pace', 'Rosario', 'Loreto'],
      professional: ['Andrea', 'Simone', 'Alex', 'Celeste', 'Daniele', 'Gabriele'],
    },
    middle: ['Maria', 'Luca', 'Paolo', 'Carlo', 'Rosa', 'Elena', 'Pietro', 'Marco', 'Anna'],
    last: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti'],
  },
  {
    code: 'ES',
    name: 'Spain',
    nationality: 'Spanish',
    language: 'Spanish',
    timezone: 'Europe/Madrid',
    nameOrder: 'western',
    phonePrefix: '+34',
    phoneFormat: 'reserved-eu',
    cities: [
      { city: 'Madrid', state: 'Madrid', postal: '28001', tz: 'Europe/Madrid' },
      { city: 'Barcelona', state: 'Catalonia', postal: '08001', tz: 'Europe/Madrid' },
      { city: 'Valencia', state: 'Valencia', postal: '46001', tz: 'Europe/Madrid' },
      { city: 'Seville', state: 'Andalusia', postal: '41001', tz: 'Europe/Madrid' },
    ],
    maleFirst: {
      modern: ['Hugo', 'Mateo', 'Martin', 'Lucas', 'Leo', 'Daniel', 'Alejandro', 'Pablo', 'Alvaro', 'Adrian'],
      traditional: ['Jose', 'Manuel', 'Antonio', 'Francisco', 'Juan', 'Pedro', 'Jesus', 'Miguel', 'Rafael', 'Joaquin'],
      professional: ['Carlos', 'Javier', 'David', 'Sergio', 'Jorge', 'Diego', 'Ivan', 'Ruben', 'Marcos', 'Enrique'],
    },
    femaleFirst: {
      modern: ['Lucia', 'Sofia', 'Martina', 'Valeria', 'Julia', 'Paula', 'Daniela', 'Carla', 'Alba', 'Emma'],
      traditional: ['Carmen', 'Maria', 'Dolores', 'Pilar', 'Teresa', 'Isabel', 'Ana', 'Rosa', 'Concepcion', 'Beatriz'],
      professional: ['Laura', 'Marta', 'Elena', 'Cristina', 'Patricia', 'Raquel', 'Nuria', 'Irene', 'Andrea', 'Clara'],
    },
    neutralFirst: {
      modern: ['Alex', 'Ariel', 'Cruz', 'Noa', 'Gael', 'Andrea', 'Cris', 'Dani'],
      traditional: ['Cruz', 'Guadalupe', 'Trinidad', 'Reyes', 'Paz', 'Rosario'],
      professional: ['Alex', 'Ariel', 'Dani', 'Cris', 'Francis', 'Andrea'],
    },
    middle: ['Jose', 'Luis', 'Angel', 'Maria', 'Del', 'Carmen', 'Pilar', 'Isabel'],
    last: ['Garcia', 'Rodriguez', 'Gonzalez', 'Fernandez', 'Lopez', 'Martinez', 'Sanchez', 'Perez', 'Gomez', 'Martin', 'Jimenez', 'Ruiz', 'Hernandez', 'Diaz', 'Moreno', 'Munoz', 'Alvarez', 'Romero', 'Alonso', 'Gutierrez', 'Navarro', 'Torres'],
  },
  {
    code: 'BR',
    name: 'Brazil',
    nationality: 'Brazilian',
    language: 'Portuguese (BR)',
    timezone: 'America/Sao_Paulo',
    nameOrder: 'western',
    phonePrefix: '+55',
    phoneFormat: 'reserved-br',
    cities: [
      { city: 'Sao Paulo', state: 'SP', postal: '01001-000', tz: 'America/Sao_Paulo' },
      { city: 'Rio de Janeiro', state: 'RJ', postal: '20040-020', tz: 'America/Sao_Paulo' },
      { city: 'Curitiba', state: 'PR', postal: '80010-000', tz: 'America/Sao_Paulo' },
      { city: 'Belo Horizonte', state: 'MG', postal: '30110-000', tz: 'America/Sao_Paulo' },
    ],
    maleFirst: {
      modern: ['Miguel', 'Arthur', 'Gael', 'Heitor', 'Theo', 'Davi', 'Gabriel', 'Bernardo', 'Samuel', 'Enzo'],
      traditional: ['Joao', 'Jose', 'Antonio', 'Francisco', 'Carlos', 'Paulo', 'Pedro', 'Marcos', 'Luiz', 'Fernando'],
      professional: ['Rafael', 'Lucas', 'Matheus', 'Bruno', 'Gustavo', 'Rodrigo', 'Thiago', 'Felipe', 'Eduardo', 'Henrique'],
    },
    femaleFirst: {
      modern: ['Helena', 'Alice', 'Laura', 'Maria', 'Sophia', 'Manuela', 'Maitê', 'Liz', 'Cecilia', 'Isabella'],
      traditional: ['Ana', 'Adriana', 'Juliana', 'Marcia', 'Fernanda', 'Patricia', 'Aline', 'Sandra', 'Cristiane', 'Luciana'],
      professional: ['Camila', 'Beatriz', 'Mariana', 'Gabriela', 'Larissa', 'Amanda', 'Bruna', 'Carolina', 'Leticia', 'Renata'],
    },
    neutralFirst: {
      modern: ['Ariel', 'Alex', 'Noah', 'Gael', 'Duda', 'Cris', 'Dani', 'Sasha'],
      traditional: ['Darci', 'Jaci', 'Juraci', 'Araci', 'Ariel', 'Cris'],
      professional: ['Ariel', 'Alex', 'Dani', 'Cris', 'Beni', 'Gabi'],
    },
    middle: ['Henrique', 'Eduardo', 'Cesar', 'Clara', 'Luiza', 'Paula', 'dos', 'da'],
    last: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Soares', 'Fernandes', 'Vieira', 'Barbosa', 'Rocha', 'Dias'],
  },
  {
    code: 'JP',
    name: 'Japan',
    nationality: 'Japanese',
    language: 'Japanese',
    timezone: 'Asia/Tokyo',
    nameOrder: 'eastern',
    phonePrefix: '+81',
    phoneFormat: 'reserved-jp',
    cities: [
      { city: 'Tokyo', state: 'Tokyo', postal: '100-0001', tz: 'Asia/Tokyo' },
      { city: 'Osaka', state: 'Osaka', postal: '530-0001', tz: 'Asia/Tokyo' },
      { city: 'Yokohama', state: 'Kanagawa', postal: '220-0001', tz: 'Asia/Tokyo' },
      { city: 'Kyoto', state: 'Kyoto', postal: '600-8001', tz: 'Asia/Tokyo' },
    ],
    maleFirst: {
      modern: ['Haruto', 'Ren', 'Minato', 'Yuto', 'Daichi', 'Riku', 'Sora', 'Kaito', 'Itsuki', 'Haruki'],
      traditional: ['Kenji', 'Takashi', 'Hiroshi', 'Kazuo', 'Makoto', 'Takeshi', 'Masahiro', 'Tetsuya', 'Satoshi', 'Koji'],
      professional: ['Daiki', 'Shota', 'Kenta', 'Tsubasa', 'Ryota', 'Yusuke', 'Naoki', 'Shinji', 'Keisuke', 'Tomohiro'],
    },
    femaleFirst: {
      modern: ['Himari', 'Hina', 'Yua', 'Mei', 'Riko', 'Mio', 'Sakura', 'Yuna', 'Aoi', 'Koharu'],
      traditional: ['Keiko', 'Yoko', 'Kyoko', 'Sachiko', 'Kazuko', 'Tomoko', 'Noriko', 'Fumiko', 'Akiko', 'Michiko'],
      professional: ['Haruka', 'Ayaka', 'Natsuki', 'Kana', 'Erika', 'Mai', 'Yui', 'Misaki', 'Rina', 'Shiori'],
    },
    neutralFirst: {
      modern: ['Aoi', 'Hinata', 'Ren', 'Sora', 'Haru', 'Kaoru', 'Akira', 'Jun', 'Natsuki', 'Hikaru'],
      traditional: ['Akira', 'Kaoru', 'Jun', 'Makoto', 'Shinobu', 'Izumi', 'Minoru', 'Chiaki'],
      professional: ['Haru', 'Ren', 'Kaoru', 'Hikaru', 'Akira', 'Jun', 'Nao', 'Ryo'],
    },
    middle: [],
    last: ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu', 'Saito'],
    nativeScriptSamples: {
      map: {
        Haruto: '陽翔', Ren: '蓮', Kenji: '健二', Takashi: '隆', Daiki: '大輝',
        Himari: '陽葵', Sakura: 'さくら', Haruka: '遥', Aoi: '葵', Sora: '空',
        Sato: '佐藤', Suzuki: '鈴木', Takahashi: '高橋', Tanaka: '田中', Watanabe: '渡辺',
        Ito: '伊藤', Yamamoto: '山本', Nakamura: '中村', Kobayashi: '小林', Kato: '加藤',
      },
    },
  },
  {
    code: 'KR',
    name: 'South Korea',
    nationality: 'South Korean',
    language: 'Korean',
    timezone: 'Asia/Seoul',
    nameOrder: 'eastern',
    phonePrefix: '+82',
    phoneFormat: 'reserved-kr',
    cities: [
      { city: 'Seoul', state: 'Seoul', postal: '04524', tz: 'Asia/Seoul' },
      { city: 'Busan', state: 'Busan', postal: '47545', tz: 'Asia/Seoul' },
      { city: 'Incheon', state: 'Incheon', postal: '21554', tz: 'Asia/Seoul' },
      { city: 'Daejeon', state: 'Daejeon', postal: '35242', tz: 'Asia/Seoul' },
    ],
    maleFirst: {
      modern: ['Minjun', 'Seojun', 'Doyun', 'Siwoo', 'Taeyang', 'Hajun', 'Eunwoo', 'Yejun', 'Juwon', 'Hyunjin'],
      traditional: ['Minho', 'Junghoon', 'Sanghoon', 'Youngho', 'Donghyun', 'Jaesung', 'Kyungsoo', 'Sungmin', 'Taehyun', 'Hyunwoo'],
      professional: ['Jisung', 'Hyunbin', 'Seunghyun', 'Woojin', 'Chanwoo', 'Jinho', 'Minki', 'Jaehyun', 'Dohyun', 'Seungmin'],
    },
    femaleFirst: {
      modern: ['Seoyeon', 'Seoyun', 'Jiwoo', 'Haeyun', 'Jimin', 'Soyeon', 'Chaeun', 'Dain', 'Sua', 'Nayeon'],
      traditional: ['Mina', 'Jihye', 'Eunji', 'Soojin', 'Hyejin', 'Sunhee', 'Myunghee', 'Youngae', 'Hyunjung', 'Kyungmin'],
      professional: ['Yuna', 'Jiyeon', 'Haejin', 'Bora', 'Sooyoung', 'Haeun', 'Chaewon', 'Minji', 'Yerin', 'Dahyun'],
    },
    neutralFirst: {
      modern: ['Jiwon', 'Suhyun', 'Jimin', 'Haerin', 'Siwoo', 'Yujin', 'Hyun', 'Minjae'],
      traditional: ['Young', 'Kyung', 'Jiwon', 'Hyun', 'Jin', 'Jung', 'Min'],
      professional: ['Jiwon', 'Suhyun', 'Jimin', 'Yujin', 'Hyun', 'Jae', 'Minjae'],
    },
    middle: [],
    last: ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim', 'Han', 'Oh', 'Seo', 'Shin', 'Kwon', 'Hwang', 'Ahn', 'Song', 'Ryu', 'Hong'],
    nativeScriptSamples: {
      map: {
        Minjun: '민준', Seojun: '서준', Jiwon: '지원', Minho: '민호',
        Seoyeon: '서연', Jiwoo: '지우', Jimin: '지민', Yuna: '유나',
        Kim: '김', Lee: '이', Park: '박', Choi: '최', Jung: '정',
        Kang: '강', Cho: '조', Yoon: '윤', Han: '한', Shin: '신',
      },
    },
  },
  {
    code: 'INTL',
    name: 'Other International',
    nationality: 'International',
    language: 'Multilingual',
    timezone: 'UTC',
    nameOrder: 'western',
    phonePrefix: '+41',
    phoneFormat: 'reserved-intl',
    cities: [
      { city: 'Zurich', state: 'Zurich', postal: '8001', tz: 'Europe/Zurich' },
      { city: 'Amsterdam', state: 'North Holland', postal: '1011 AA', tz: 'Europe/Amsterdam' },
      { city: 'Singapore', state: 'Central', postal: '018956', tz: 'Asia/Singapore' },
      { city: 'Dublin', state: 'Leinster', postal: 'D01 F5P2', tz: 'Europe/Dublin' },
      { city: 'Stockholm', state: 'Stockholm', postal: '111 22', tz: 'Europe/Stockholm' },
    ],
    maleFirst: {
      modern: ['Lukas', 'Soren', 'Mateo', 'Mikkel', 'Daan', 'Elias', 'Niklas', 'Emil', 'Henrik', 'Rayan'],
      traditional: ['Anders', 'Willem', 'Pieter', 'Johan', 'Sven', 'Magnus', 'Caspar', 'Viktor', 'Tomas', 'Oskar'],
      professional: ['Matthijs', 'Kasper', 'Bram', 'Jonas', 'David', 'Niels', 'Karel', 'Jan', 'Filip', 'Adrian'],
    },
    femaleFirst: {
      modern: ['Freja', 'Astrid', 'Lotte', 'Nora', 'Mila', 'Sofia', 'Linnea', 'Sanne', 'Eva', 'Maya'],
      traditional: ['Katarina', 'Anouk', 'Ingrid', 'Helena', 'Greta', 'Birgit', 'Margit', 'Beatrix', 'Clara', 'Anna'],
      professional: ['Sanne', 'Fleur', 'Maren', 'Linn', 'Tessa', 'Amara', 'Zara', 'Nadia', 'Elena', 'Veronika'],
    },
    neutralFirst: {
      modern: ['Soren', 'Mika', 'Robin', 'Noa', 'Alex', 'Sam', 'Eden', 'Kai', 'Sasha', 'Jules'],
      traditional: ['Jan', 'Kim', 'Alex', 'Robin', 'Sasha', 'Kris', 'Francis', 'Dominik'],
      professional: ['Sam', 'Robin', 'Alex', 'Kim', 'Soren', 'Noa', 'Kai', 'Jules'],
    },
    middle: ['Jan', 'Marie', 'van', 'Linn', 'Ray', 'Rose', 'Lee', 'Anne'],
    last: ['De Vries', 'Van Dijk', 'Lindqvist', 'Johansson', 'Nielsen', 'Jensen', 'Hansen', 'Kowalski', 'Novak', 'Horvat', 'Varga', 'Keller', 'Brunner', 'Steiner', 'Bakker', 'Jansen', 'Meijer', 'Bergstrom', 'Solberg', 'Morales'],
  },
];

export function getRegionConfig(code) {
  if (!code || code === 'RANDOM') {
    const idx = Math.floor(Math.random() * REGION_CATALOG.length);
    return REGION_CATALOG[idx];
  }
  return REGION_CATALOG.find((r) => r.code === code) || REGION_CATALOG[0];
}

function capitalizeWord(word) {
  if (!word) return '';
  const trimmed = String(word).trim();
  if (!trimmed) return '';
  if (trimmed === 'van' || trimmed === 'dos' || trimmed === 'da' || trimmed === 'ul' || trimmed === 'al') {
    return trimmed;
  }
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function cleanNameEntry(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .map(capitalizeWord)
    .join(' ');
}

export function getDatabaseInventoryStats(customPacks = []) {
  let bundledRecordCount = 0;
  let theoreticalCombinations = 0;

  for (const reg of REGION_CATALOG) {
    const maleTotal =
      reg.maleFirst.modern.length + reg.maleFirst.traditional.length + reg.maleFirst.professional.length;
    const femaleTotal =
      reg.femaleFirst.modern.length + reg.femaleFirst.traditional.length + reg.femaleFirst.professional.length;
    const neutralTotal =
      reg.neutralFirst.modern.length + reg.neutralFirst.traditional.length + reg.neutralFirst.professional.length;
    const firstTotal = maleTotal + femaleTotal + neutralTotal;
    const middleTotal = Math.max(1, reg.middle.length);
    const lastTotal = reg.last.length;

    bundledRecordCount += firstTotal + reg.middle.length + lastTotal;
    // Include with/without middle name combinatorial capacity per region
    theoreticalCombinations += firstTotal * lastTotal * (1 + middleTotal);
  }

  let customRecordCount = 0;
  let customCombinations = 0;
  for (const pack of customPacks || []) {
    const mf = (pack.maleFirst || []).length;
    const ff = (pack.femaleFirst || []).length;
    const nf = (pack.neutralFirst || []).length;
    const mid = (pack.middle || []).length;
    const lst = (pack.last || []).length;
    const packEntries = mf + ff + nf + mid + lst;
    customRecordCount += packEntries;
    if ((mf + ff + nf) > 0 && lst > 0) {
      customCombinations += (mf + ff + nf) * lst * Math.max(1, mid + 1);
    }
  }

  // Cross-regional international pairings expand unique combinations honestly beyond 1M+
  const totalFirstAcrossRegions = REGION_CATALOG.reduce(
    (sum, r) =>
      sum +
      r.maleFirst.modern.length +
      r.maleFirst.traditional.length +
      r.maleFirst.professional.length +
      r.femaleFirst.modern.length +
      r.femaleFirst.traditional.length +
      r.femaleFirst.professional.length +
      r.neutralFirst.modern.length +
      r.neutralFirst.traditional.length +
      r.neutralFirst.professional.length,
    0
  );
  const totalMiddleAcrossRegions = REGION_CATALOG.reduce((sum, r) => sum + r.middle.length, 0);
  const totalLastAcrossRegions = REGION_CATALOG.reduce((sum, r) => sum + r.last.length, 0);

  const crossRegionalCombinations =
    totalFirstAcrossRegions * totalLastAcrossRegions * (1 + Math.min(25, Math.floor(totalMiddleAcrossRegions / 4)));

  return {
    version: CORE_DATASET_VERSION,
    regionCount: REGION_CATALOG.length,
    bundledNameRecords: bundledRecordCount,
    customPackCount: (customPacks || []).length,
    customPackNameRecords: customRecordCount,
    totalLoadedNameRecords: bundledRecordCount + customRecordCount,
    regionalUniqueCombinations: theoreticalCombinations + customCombinations,
    crossRegionalUniqueCombinations: crossRegionalCombinations + customCombinations,
    sources: DATASET_SOURCES,
  };
}

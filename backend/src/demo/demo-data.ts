/** Contenu de la démonstration : une agence fictive à Antananarivo. Personnes et sociétés inventées. */

export type DemoRole = 'admin' | 'manager' | 'collaborator';

export const USERS: { key: string; name: string; role: DemoRole; job: string; salary: number; dependents: number }[] = [
  { key: 'admin', name: 'Hanta Rakotoarisoa', role: 'admin', job: 'Directrice générale', salary: 4_200_000, dependents: 2 },
  { key: 'manager', name: 'Mamy Andriamihaja', role: 'manager', job: 'Chef de projet', salary: 2_600_000, dependents: 1 },
  { key: 'collaborateur', name: 'Voahangy Raharisoa', role: 'collaborator', job: 'Graphiste', salary: 1_450_000, dependents: 0 },
  { key: 'tiana', name: 'Tiana Razafindrakoto', role: 'collaborator', job: 'Développeur web', salary: 1_900_000, dependents: 2 },
  { key: 'lova', name: 'Lova Rasolonjatovo', role: 'collaborator', job: 'Community manager', salary: 1_200_000, dependents: 0 },
];

export const CLIENTS = [
  { name: 'Hôtel Ravinala', contact: 'Nirina Rabe', sector: 'hotel-ravinala' },
  { name: 'Vanille du Nord', contact: 'Jean Botozafy', sector: 'vanille-du-nord' },
  { name: 'Clinique Soa', contact: 'Dr Lalao Ranaivo', sector: 'clinique-soa' },
  { name: 'Transports Mahefa', contact: 'Mahefa Rakoto', sector: 'transports-mahefa' },
  { name: 'École Les Baobabs', contact: 'Sahondra Ravelo', sector: 'ecole-baobabs' },
  { name: 'Maison Lamba', contact: 'Fara Randria', sector: 'maison-lamba' },
  { name: 'Solaire Océan Indien', contact: 'Eric Andrianina', sector: 'solaire-oi' },
];

/** `client` : indice dans CLIENTS. Échéances en jours par rapport à aujourd'hui. */
export const PROJECTS: {
  client: number;
  title: string;
  budget: number;
  due: number;
  status: 'pending' | 'ongoing' | 'delivered';
  tasks: string[];
}[] = [
  { client: 0, title: 'Refonte du site de réservation', budget: 18_500_000, due: 35, status: 'ongoing', tasks: ['Atelier de cadrage', 'Maquettes des pages clés', 'Intégration du moteur de réservation', 'Recette et corrections', 'Mise en ligne'] },
  { client: 1, title: 'Identité visuelle et packaging', budget: 9_800_000, due: 12, status: 'ongoing', tasks: ['Recherche de pistes', 'Logo et charte graphique', 'Étiquettes et coffrets', 'Suivi d’impression'] },
  { client: 2, title: 'Site vitrine et prise de rendez-vous', budget: 12_000_000, due: -20, status: 'delivered', tasks: ['Arborescence et contenus', 'Développement du site', 'Formation de l’équipe'] },
  { client: 3, title: 'Application de suivi des livraisons', budget: 32_000_000, due: 80, status: 'ongoing', tasks: ['Étude des besoins', 'Prototype mobile', 'Suivi GPS des camions', 'Tests avec les chauffeurs'] },
  { client: 4, title: 'Campagne d’inscription', budget: 4_500_000, due: -5, status: 'ongoing', tasks: ['Plan média', 'Visuels pour les réseaux', 'Bilan de campagne'] },
  { client: 5, title: 'Boutique en ligne', budget: 15_200_000, due: 55, status: 'pending', tasks: ['Choix de la solution', 'Photographie des produits', 'Paiement mobile money'] },
];

/** Factures, de la plus ancienne à la plus récente. `paid` : part réglée (1 = soldée). */
export const INVOICES: {
  client: number;
  project?: number;
  daysAgo: number;
  paid: number;
  lines: [description: string, quantity: number, unitPrice: number][];
}[] = [
  { client: 2, project: 2, daysAgo: 168, paid: 1, lines: [['Site vitrine — acompte de 40 %', 1, 4_800_000]] },
  { client: 0, daysAgo: 155, paid: 1, lines: [['Audit du site existant', 3, 450_000]] },
  { client: 4, daysAgo: 140, paid: 1, lines: [['Création de supports de rentrée', 1, 1_900_000], ['Impression de flyers', 2000, 350]] },
  { client: 1, daysAgo: 126, paid: 1, lines: [['Étude de marque', 5, 480_000]] },
  { client: 2, project: 2, daysAgo: 112, paid: 1, lines: [['Site vitrine — mi-parcours', 1, 3_600_000]] },
  { client: 3, project: 3, daysAgo: 98, paid: 1, lines: [['Application livraisons — étude des besoins', 8, 520_000]] },
  { client: 0, project: 0, daysAgo: 84, paid: 1, lines: [['Refonte du site — acompte de 30 %', 1, 5_550_000]] },
  { client: 6, daysAgo: 77, paid: 1, lines: [['Vidéo de présentation', 1, 3_200_000], ['Sous-titrage', 2, 180_000]] },
  { client: 5, daysAgo: 63, paid: 1, lines: [['Séance photo de la collection', 2, 850_000]] },
  { client: 1, project: 1, daysAgo: 56, paid: 1, lines: [['Logo et charte graphique', 1, 3_900_000]] },
  { client: 3, project: 3, daysAgo: 49, paid: 0.5, lines: [['Application livraisons — prototype', 1, 9_600_000]] },
  { client: 2, project: 2, daysAgo: 42, paid: 0, lines: [['Site vitrine — solde', 1, 3_600_000]] },
  { client: 4, project: 4, daysAgo: 30, paid: 1, lines: [['Campagne d’inscription — conception', 1, 2_200_000]] },
  { client: 0, project: 0, daysAgo: 21, paid: 0.4, lines: [['Refonte du site — maquettes', 1, 5_550_000]] },
  { client: 6, daysAgo: 12, paid: 0, lines: [['Gestion des réseaux sociaux', 1, 1_250_000], ['Campagne sponsorisée', 1, 800_000]] },
  { client: 1, project: 1, daysAgo: 5, paid: 0, lines: [['Étiquettes et coffrets — conception', 3, 1_100_000]] },
];

export const QUOTES: { client: number; daysAgo: number; accepted: boolean; line: [string, number, number] }[] = [
  { client: 5, daysAgo: 18, accepted: true, line: ['Boutique en ligne clé en main', 1, 15_200_000] },
  { client: 6, daysAgo: 9, accepted: false, line: ['Site et simulateur solaire', 1, 13_400_000] },
  { client: 4, daysAgo: 3, accepted: false, line: ['Journal de l’école — mise en page annuelle', 4, 650_000] },
];

/** Dépenses répétées chaque mois, puis dépenses ponctuelles. */
export const MONTHLY_EXPENSES: { title: string; supplier: string; category: string; ht: number; vat: number; day: number }[] = [
  { title: 'Loyer des bureaux', supplier: 'Immobilière Analakely', category: 'Loyer et charges', ht: 1_800_000, vat: 0, day: 2 },
  { title: 'Internet fibre', supplier: 'Réseau Express', category: 'Télécommunications', ht: 320_000, vat: 0.2, day: 5 },
  { title: 'Suite graphique', supplier: 'Studio Logiciels', category: 'Logiciels et abonnements', ht: 410_000, vat: 0.2, day: 8 },
];
export const EXPENSES: { title: string; supplier: string; category: string; ht: number; vat: number; daysAgo: number; paid: boolean; project?: number }[] = [
  { title: 'Ordinateur portable', supplier: 'Info Plus', category: 'Matériel', ht: 4_100_000, vat: 0.2, daysAgo: 120, paid: true },
  { title: 'Déplacement à Sambava', supplier: 'Air Océan', category: 'Déplacements', ht: 1_250_000, vat: 0, daysAgo: 70, paid: true, project: 1 },
  { title: 'Location de matériel photo', supplier: 'Photo Pro', category: 'Matériel', ht: 600_000, vat: 0.2, daysAgo: 61, paid: true },
  { title: 'Publicité sur les réseaux', supplier: 'Régie Digitale', category: 'Marketing', ht: 750_000, vat: 0.2, daysAgo: 26, paid: true, project: 4 },
  { title: 'Hébergement des sites', supplier: 'Cloud Océan', category: 'Logiciels et abonnements', ht: 540_000, vat: 0.2, daysAgo: 6, paid: false },
];

export const INTERACTIONS: { client: number; daysAgo: number; type: 'call' | 'email' | 'meeting' | 'visit'; summary: string }[] = [
  { client: 0, daysAgo: 25, type: 'meeting', summary: 'Présentation des maquettes : validées, avec un ajustement sur la page Chambres.' },
  { client: 0, daysAgo: 4, type: 'call', summary: 'Point d’avancement. Le client souhaite ouvrir les réservations avant la haute saison.' },
  { client: 1, daysAgo: 8, type: 'email', summary: 'Envoi des trois propositions de coffrets.' },
  { client: 3, daysAgo: 15, type: 'visit', summary: 'Visite du dépôt et essai du prototype avec deux chauffeurs.' },
  { client: 6, daysAgo: 2, type: 'call', summary: 'Relance sur le devis du simulateur : réponse attendue cette semaine.' },
];

export const ARTICLES: { title: string; section: string; paragraphs: string[] }[] = [
  { title: 'Bienvenue dans l’équipe', section: 'Général', paragraphs: ['Cette page réunit l’essentiel pour bien démarrer : horaires, contacts et outils.', 'Le point d’équipe a lieu chaque lundi à 9 h.'] },
  { title: 'Lancer un nouveau projet', section: 'Procédures', paragraphs: ['Faire valider le devis par le client avant de créer le projet.', 'Créer les tâches, fixer les échéances, puis facturer l’acompte.'] },
];

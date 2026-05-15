export interface NavigationItem {
  id: string;
  title: string;
  type: 'item' | 'collapse' | 'group';
  translate?: string;
  icon?: string;
  hidden?: boolean;
  url?: string;
  classes?: string;
  exactMatch?: boolean;
  external?: boolean;
  target?: boolean;
  breadcrumbs?: boolean;
  badge?: {
    title?: string;
    type?: string;
  };
  children?: NavigationItem[];
}

export const NavigationItems: NavigationItem[] = [
  {
    id: 'navigation',
    title: 'Navigation',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'dashboard',
        title: 'Dashboard',
        type: 'item',
        url: '/dashboard/analytics',
        icon: 'feather icon-home',
        classes: 'nav-item',
        breadcrumbs: true
      }
    ]
  },
{
    id: 'dashboard',
    title: 'Dashboard',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'dashboard',
        title: 'Dashboard',
        type: 'item',
        url: '/dashboard/dashboard',
        icon: 'feather icon-home',
        classes: 'nav-item',
        breadcrumbs: true
      }
    ]
  },
  // ===== GESTION DES REMBOURSEMENTS (COMME CATÉGORIES ET PROJETS) =====
  {
    id: 'reimbursements-management',
    title: 'Gestion des remboursements',
    type: 'group',
    icon: 'icon-group',
    children: [
       {
        id: 'validated-notes',
        title: 'Notes à rembourser',
        type: 'item',
        url: '/dashboard/validated-notes',
        icon: 'feather icon-check-circle',
        classes: 'nav-item',
        breadcrumbs: true,
      },
      {
        id: 'reimbursements-pending',
        title: 'En attente de paiement',
        type: 'item',
        url: '/dashboard/reimbursements-pending',
        icon: 'feather icon-clock',
        classes: 'nav-item',
        breadcrumbs: true,

      },
      {
        id: 'archive',
        title: 'Archive administrative',
        type: 'item',
        url: '/dashboard/archive',
        icon: 'feather icon-folder',
        classes: 'nav-item',
        breadcrumbs: true,
      },
    ]
  },

  // ===== GESTION DES UTILISATEURS =====
  {
    id: 'users-management',
    title: 'Gestion des utilisateurs',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'users',
        title: 'Utilisateurs',
        type: 'collapse',
        icon: 'feather icon-users',
        classes: 'nav-item pcoded-hasmenu',
        children: [
          {
            id: 'list-users',
            title: 'Liste des utilisateurs',
            type: 'item',
            url: '/dashboard/users',
            icon: 'feather icon-list',
            classes: 'nav-item',
            breadcrumbs: true
          },
          {
            id: 'add-users',
            title: 'Ajouter un utilisateur',
            type: 'item',
            url: '/dashboard/add-users',
            icon: 'feather icon-user-plus',
            classes: 'nav-item',
            breadcrumbs: true
          }
        ]
      }
    ]
  },

  // ===== GESTION DES DÉPARTEMENTS =====
  {
    id: 'departments-management',
    title: 'Gestion des départements',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'departments',
        title: 'Départements',
        type: 'item',
        url: '/dashboard/departments',
        icon: 'feather icon-grid',
        classes: 'nav-item',
        breadcrumbs: true
      }
    ]
  },

  // ===== GESTION DES CATÉGORIES =====
  {
    id: 'categories-management',
    title: 'Gestion des catégories',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'categories',
        title: 'Catégories',
        type: 'item',
        url: '/dashboard/categories',
        icon: 'feather icon-tag',
        classes: 'nav-item',
        breadcrumbs: true
      }
    ]
  },

  // ===== GESTION DES PROJETS =====
  {
    id: 'projects-management',
    title: 'Gestion des projets',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'projects',
        title: 'Projets',
        type: 'item',
        url: '/dashboard/projects',
        icon: 'feather icon-briefcase',
        classes: 'nav-item',
        breadcrumbs: true
      }
    ]
  },

  // ===== PROFIL ADMIN =====
  {
    id: 'admin-profile',
    title: 'Profile',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'admin-profile',
        title: 'Profile',
        type: 'item',
        url: '/dashboard/admin-profile',
        icon: 'feather icon-tag',
        classes: 'nav-item',
        breadcrumbs: true
      }
    ]
  },

  // ===== AUTHENTIFICATION =====
  {
    id: 'authentication',
    title: 'Authentication',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'signup',
        title: 'Sign up',
        type: 'item',
        url: '/dashboard/auth/register',
        icon: 'feather icon-at-sign',
        classes: 'nav-item',
        breadcrumbs: false
      },
      {
        id: 'signin',
        title: 'Sign in',
        type: 'item',
        url: '/dashboard/auth/login',
        icon: 'feather icon-log-in',
        classes: 'nav-item',
        breadcrumbs: false
      }
    ]
  },

  // ===== CHART =====
  {
    id: 'chart',
    title: 'Chart',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'apexchart',
        title: 'ApexChart',
        type: 'item',
        url: '/dashboard/chart',
        icon: 'feather icon-pie-chart',
        classes: 'nav-item'
      }
    ]
  },

  // ===== FORMS & TABLES =====
  {
    id: 'forms-tables',
    title: 'Forms & Tables',
    type: 'group',
    icon: 'icon-group',
    children: [
      { 
        id: 'forms', 
        title: 'Basic Forms', 
        type: 'item', 
        url: '/dashboard/forms', 
        icon: 'feather icon-file-text', 
        classes: 'nav-item' 
      },
      { 
        id: 'tables', 
        title: 'Tables', 
        type: 'item', 
        url: '/dashboard/tables', 
        icon: 'feather icon-server', 
        classes: 'nav-item' 
      }
    ]
  },

  // ===== OTHER =====
  {
    id: 'other',
    title: 'Other',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'sample-page',
        title: 'Sample Page',
        type: 'item',
        url: '/dashboard/sample-page',
        icon: 'feather icon-sidebar',
        classes: 'nav-item'
      },
      {
        id: 'menu-level',
        title: 'Menu Levels',
        type: 'collapse',
        icon: 'feather icon-menu',
        classes: 'nav-item pcoded-hasmenu',
        children: [
          { 
            id: 'menu-level-2-1', 
            title: 'Menu Level 2.1', 
            type: 'item', 
            url: '/dashboard/menu/2.1', 
            external: true, 
            classes: 'nav-item' 
          },
          {
            id: 'menu-level-2-2',
            title: 'Menu Level 2.2',
            type: 'collapse',
            classes: 'nav-item pcoded-hasmenu',
            children: [
              { 
                id: 'menu-level-2-2-1', 
                title: 'Menu Level 2.2.1', 
                type: 'item', 
                url: '/dashboard/menu/2.2.1', 
                external: true, 
                classes: 'nav-item' 
              },
              { 
                id: 'menu-level-2-2-2', 
                title: 'Menu Level 2.2.2', 
                type: 'item', 
                url: '/dashboard/menu/2.2.2', 
                external: true, 
                classes: 'nav-item' 
              }
            ]
          }
        ]
      }
    ]
  }
];
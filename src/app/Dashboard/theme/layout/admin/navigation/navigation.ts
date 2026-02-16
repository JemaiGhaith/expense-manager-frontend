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
    id: 'ui-component',
    title: 'Ui Component',
    type: 'group',
    icon: 'icon-group',
    children: [
      {
        id: 'basic',
        title: 'Component',
        type: 'collapse',
        icon: 'feather icon-box',
        classes: 'nav-item pcoded-hasmenu',
        children: [
          { id: 'button', title: 'Button', type: 'item', url: '/dashboard/component/button', classes: 'nav-item' },
          { id: 'badges', title: 'Badges', type: 'item', url: '/dashboard/component/badges', classes: 'nav-item' },
          { id: 'breadcrumb-pagination', title: 'Breadcrumb & Pagination', type: 'item', url: '/dashboard/component/breadcrumb-paging', classes: 'nav-item' },
          { id: 'collapse', title: 'Collapse', type: 'item', url: '/dashboard/component/collapse', classes: 'nav-item' },
          { id: 'tabs-pills', title: 'Tabs & Pills', type: 'item', url: '/dashboard/component/tabs-pills', classes: 'nav-item' },
          { id: 'typography', title: 'Typography', type: 'item', url: '/dashboard/component/typography', classes: 'nav-item' }
        ]
      }
    ]
  },

  {
    id: 'Authentication',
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
  {
  id: 'users',
  title: 'Users',
  type: 'group',
  icon: 'icon-group',
  children: [
    {
      id: 'list-users',
      title: 'List Users',
      type: 'item',
      url: '/dashboard/users',
      icon: 'feather icon-users',
      classes: 'nav-item',
      breadcrumbs: true
    },
    {
      id: 'add-users',
      title: 'Ajouter utilisateur',
      type: 'item',
      url: '/dashboard/add-users',
      icon: 'feather icon-users',
      classes: 'nav-item',
      breadcrumbs: true
    } 
  ]
},

{
  id: 'categories',
  title: 'Categories',
  type: 'group',
  icon: 'icon-group',
  children: [
    {
      id: 'list-categories',
      title: 'List Categories',
      type: 'item',
      url: '/dashboard/categories',
      icon: 'feather icon-tag',
      classes: 'nav-item',
      breadcrumbs: true
    }
  ]
},

{
  id: 'projects',
  title: 'Projects',
  type: 'group',
  icon: 'icon-group',
  children: [
    {
      id: 'list-projects',
      title: 'Gestion des projets',
      type: 'item',
      url: '/dashboard/projects',
      icon: 'feather icon-tag',
      classes: 'nav-item',
      breadcrumbs: true
    }
  ]
},
{
  id: 'departments',
  title: 'Departments',
  type: 'group',
  icon: 'icon-group',
  children: [
    {
      id: 'list-departments',
      title: 'Gestion des départements',
      type: 'item',
      url: '/dashboard/departments',
      icon: 'feather icon-tag',
      classes: 'nav-item',
      breadcrumbs: true
    }
  ]
},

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

  {
    id: 'forms & tables',
    title: 'Forms & Tables',
    type: 'group',
    icon: 'icon-group',
    children: [
      { id: 'forms', title: 'Basic Forms', type: 'item', url: '/dashboard/forms', icon: 'feather icon-file-text', classes: 'nav-item' },
      { id: 'tables', title: 'Tables', type: 'item', url: '/dashboard/tables', icon: 'feather icon-server', classes: 'nav-item' }
    ]
  },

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
          { id: 'menu-level-2.1', title: 'Menu Level 2.1', type: 'item', url: '/dashboard/menu/2.1', external: true, classes: 'nav-item' },
          {
            id: 'menu-level-2.2',
            title: 'Menu Level 2.2',
            type: 'collapse',
            classes: 'nav-item pcoded-hasmenu',
            children: [
              { id: 'menu-level-2.2.1', title: 'Menu Level 2.2.1', type: 'item', url: '/dashboard/menu/2.2.1', external: true, classes: 'nav-item' },
              { id: 'menu-level-2.2.2', title: 'Menu Level 2.2.2', type: 'item', url: '/dashboard/menu/2.2.2', external: true, classes: 'nav-item' }
            ]
          }
        ]
      }
    ]
  }
];

import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home.component').then(m => m.HomeComponent),
    title: 'Growth Marketing Agency | Digital Marketing, Meta Ads & Website Development'
  },
  {
    path: 'about',
    loadComponent: () => import('./features/about/about.component').then(m => m.AboutComponent),
    title: 'About Us | Growth Marketing Agency'
  },
  {
    path: 'services',
    loadComponent: () => import('./features/services/services.component').then(m => m.ServicesComponent),
    title: 'Digital Marketing & Website Services | Growth Marketing Agency'
  },
  {
    path: 'blog',
    loadComponent: () => import('./features/blog/blog.component').then(m => m.BlogComponent),
    title: 'Marketing Blog & Growth Insights | Growth Marketing Agency'
  },
  {
    path: 'blog/:slug',
    loadComponent: () => import('./features/blog/blog-article.component').then(m => m.BlogArticleComponent),
    title: 'Article | Growth Marketing Agency'
  },
  {
    path: '**',
    redirectTo: ''
  }
];

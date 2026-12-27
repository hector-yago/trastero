import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'plano' },
  { path: 'plano', loadComponent: () => import('./pages/plan').then((m) => m.PlanPage) },
  { path: 'bultos', loadComponent: () => import('./pages/items').then((m) => m.ItemsPage) },
  { path: 'bulto/:id', loadComponent: () => import('./pages/item-form').then((m) => m.ItemFormPage) },
  { path: 'mueble/:id', loadComponent: () => import('./pages/front').then((m) => m.FrontPage) },
  { path: 'mueble/:id/editar', loadComponent: () => import('./pages/furniture-form').then((m) => m.FurnitureFormPage) },
  { path: 'buscar', loadComponent: () => import('./pages/search').then((m) => m.SearchPage) },
  { path: 'fuera', loadComponent: () => import('./pages/out').then((m) => m.OutPage) },
  { path: 'cabe', loadComponent: () => import('./pages/fit').then((m) => m.FitPage) },
  { path: 'etiquetas', loadComponent: () => import('./pages/labels').then((m) => m.LabelsPage) },
  { path: 'escanear', loadComponent: () => import('./pages/scan').then((m) => m.ScanPage) },
  { path: '3d', loadComponent: () => import('./pages/view3d').then((m) => m.View3dPage) },
  { path: 'ajustes', loadComponent: () => import('./pages/settings').then((m) => m.SettingsPage) },
  { path: '**', redirectTo: 'plano' },
];

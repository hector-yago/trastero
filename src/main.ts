import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { applyTheme, readTheme } from './app/core/theme';

applyTheme(readTheme());
bootstrapApplication(App, appConfig).catch((err) => console.error(err));

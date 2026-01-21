import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PublicComponent } from './public-component/public-component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('coralio-master');
}

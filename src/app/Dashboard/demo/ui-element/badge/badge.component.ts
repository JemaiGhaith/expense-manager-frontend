// angular import
import { Component } from '@angular/core';
import { SharedModule } from '../../../theme/shared/shared.module';

// project import

@Component({
  selector: 'app-badge',
  imports: [SharedModule],
  templateUrl: './badge.component.html',
  styleUrls: ['./badge.component.scss']
})
export class BadgeComponent {}

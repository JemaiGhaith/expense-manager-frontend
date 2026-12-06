// angular import
import { Component } from '@angular/core';
import { SharedModule } from '../../../theme/shared/shared.module';

// project import

@Component({
  selector: 'app-sample-page',
  imports: [SharedModule],
  templateUrl: './sample-page.component.html',
  styleUrls: ['./sample-page.component.scss']
})
export class SamplePageComponent {}

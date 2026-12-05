import { AfterViewInit, Component, ElementRef, ViewChild } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-sign-in-up',
  imports: [RouterModule],
  templateUrl:'./sign-in-up.html',
  styleUrl: './sign-in-up.scss',
})
export class SignInUp implements AfterViewInit {

  @ViewChild('container') container!: ElementRef<HTMLDivElement>;

  ngAfterViewInit(): void {
    // état initial (équivalent à ton setTimeout)
    setTimeout(() => {
      this.container.nativeElement.classList.add('sign-in');
    }, 200);
  }

  signUp(): void {
    this.container.nativeElement.classList.add('right-panel-active');
  }

  signIn(): void {
    this.container.nativeElement.classList.remove('right-panel-active');
  }
}